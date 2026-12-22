package com.vega

import android.util.Log
import com.facebook.react.modules.network.OkHttpClientFactory
import com.facebook.react.modules.network.ReactCookieJarContainer
import okhttp3.Cache
import okhttp3.Call
import okhttp3.EventListener
import okhttp3.Handshake
import okhttp3.Protocol
import okhttp3.Response
import okhttp3.ConnectionPool
import okhttp3.Dispatcher
import okhttp3.Dns
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.OkHttpClient
import okhttp3.dnsoverhttps.DnsOverHttps
import java.io.File
import java.net.Inet4Address
import java.net.Inet6Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Proxy
import java.net.UnknownHostException
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ExecutorCompletionService
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Resolves every hostname through DNS-over-HTTPS (Cloudflare, then Google) and only then
 * falls back to the system resolver. Indian ISPs poison/blocked-page many provider and CDN
 * domains at the DNS level, which makes axios calls and ExoPlayer downloads fail on a plain
 * client. React Native's network module, Fresco and react-native-video (DataSourceUtil uses
 * OkHttpClientProvider.getOkHttpClient()) all share the client built here.
 */
class K45DohOkHttpFactory(private val cacheDir: File) : OkHttpClientFactory {

    // Providers, CDNs and image hosts together easily exceed OkHttp's default of 5 idle
    // connections, which evicted the provider's own warm connection while posters loaded.
    // A new HTTPS connection here costs 1-2 s (TCP + TLS on a high-latency link).
    private val connectionPool = ConnectionPool(24, 5, TimeUnit.MINUTES)

    private val bootstrapClient: OkHttpClient by lazy {
        OkHttpClient.Builder()
            .cache(Cache(File(cacheDir, "k45_dns_cache"), 5L * 1024 * 1024))
            .connectTimeout(8, TimeUnit.SECONDS)
            .readTimeout(8, TimeUnit.SECONDS)
            .build()
    }

    private fun doh(url: String, vararg ips: String): Dns? = try {
        DnsOverHttps.Builder()
            .client(bootstrapClient)
            .url(url.toHttpUrl())
            .bootstrapDnsHosts(ips.map { InetAddress.getByName(it) })
            .build()
    } catch (e: Exception) {
        null
    }

    private val resolvers: List<Dns> by lazy {
        listOfNotNull(
            doh("https://1.1.1.1/dns-query", "1.1.1.1", "1.0.0.1"),
            doh("https://dns.google/dns-query", "8.8.8.8", "8.8.4.4"),
        )
    }

    /**
     * DoH answers include AAAA records even when the current network has no usable IPv6
     * route (common on Indian mobile ISPs and on emulators). OkHttp connects in the order
     * the Dns returns, so an unreachable IPv6 address burns the whole connect timeout before
     * IPv4 is tried. Keep IPv6 as a fallback but never hand it back ahead of IPv4.
     */
    private fun ipv4First(addresses: List<InetAddress>): List<InetAddress> {
        val v4 = addresses.filterIsInstance<Inet4Address>()
        return if (v4.isEmpty()) addresses else v4 + addresses.filterIsInstance<Inet6Address>()
    }

    /**
     * Every request a provider, Fresco or the video player makes goes through lookup().
     * Resolving each time cost a DoH round trip (or at best a disk-cache read), and the
     * resolvers were tried one after another, so a slow Cloudflare answer delayed every
     * request to a new host. Answers are now kept in memory for a few minutes and both
     * DoH resolvers are asked at once; the first usable answer wins.
     */
    private class CachedAnswer(val addresses: List<InetAddress>, val resolvedAt: Long)

    private val lookupPool = Executors.newCachedThreadPool { runnable ->
        Thread(runnable, "k45-doh").apply { isDaemon = true }
    }

    /**
     * Answers survive app restarts (a small file in the cache dir). A DoH lookup on this
     * kind of connection costs 0.5-1.2 s per host, so every launch used to pay it again for
     * every provider, CDN and image host. Fresh answers (< 5 min) are used as they are;
     * older ones (< 24 h) are used at once and refreshed in the background. A host whose
     * cached address stops accepting connections is dropped (see connectFailed below), so
     * the next attempt resolves it again.
     */
    private val answersFile = File(cacheDir, "k45_dns_answers.txt")
    private val answers: ConcurrentHashMap<String, CachedAnswer> by lazy { loadAnswers() }
    private val refreshing = ConcurrentHashMap.newKeySet<String>()
    private val saveScheduled = AtomicBoolean(false)

    private fun loadAnswers(): ConcurrentHashMap<String, CachedAnswer> {
        val map = ConcurrentHashMap<String, CachedAnswer>()
        try {
            if (!answersFile.exists()) return map
            val now = System.currentTimeMillis()
            answersFile.forEachLine { line ->
                val parts = line.split('\t')
                if (parts.size != 3) return@forEachLine
                val host = parts[0]
                val at = parts[1].toLongOrNull() ?: return@forEachLine
                if (now - at > DNS_STALE_MAX_MS) return@forEachLine
                val ips = parts[2].split(',').filter { it.isNotBlank() }.mapNotNull { ip ->
                    try { InetAddress.getByAddress(host, InetAddress.getByName(ip).address) } catch (_: Exception) { null }
                }
                if (ips.isNotEmpty()) map[host] = CachedAnswer(ips, at)
            }
        } catch (_: Exception) {
            // A damaged cache file only costs fresh lookups.
        }
        return map
    }

    private fun scheduleSave() {
        if (!saveScheduled.compareAndSet(false, true)) return
        lookupPool.execute {
            try {
                Thread.sleep(2000)
                saveScheduled.set(false)
                val text = answers.entries.joinToString("\n") { (host, answer) ->
                    host + "\t" + answer.resolvedAt + "\t" +
                        answer.addresses.mapNotNull { it.hostAddress }.joinToString(",")
                }
                val tmp = File(cacheDir, "k45_dns_answers.tmp")
                tmp.writeText(text)
                tmp.renameTo(answersFile)
            } catch (_: Exception) {
                saveScheduled.set(false)
            }
        }
    }

    private fun remember(hostname: String, addresses: List<InetAddress>) {
        if (addresses.isEmpty()) return
        if (answers.size > DNS_CACHE_MAX_HOSTS) answers.clear()
        answers[hostname] = CachedAnswer(addresses, System.currentTimeMillis())
        scheduleSave()
    }

    fun forget(hostname: String) {
        if (answers.remove(hostname) != null) scheduleSave()
    }

    private fun resolveFresh(hostname: String): List<InetAddress> {
        if (resolvers.isNotEmpty()) {
            val race = ExecutorCompletionService<List<InetAddress>>(lookupPool)
            val pending = resolvers.map { resolver -> race.submit { resolver.lookup(hostname) } }
            try {
                val deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(DOH_TIMEOUT_SECONDS)
                repeat(pending.size) {
                    val remaining = deadline - System.nanoTime()
                    if (remaining <= 0) return@repeat
                    val done = race.poll(remaining, TimeUnit.NANOSECONDS) ?: return@repeat
                    val result = try { done.get() } catch (_: Exception) { null }
                    if (!result.isNullOrEmpty()) return ipv4First(result)
                }
            } finally {
                pending.forEach { it.cancel(true) }
            }
        }
        return ipv4First(Dns.SYSTEM.lookup(hostname))
    }

    private fun refreshInBackground(hostname: String) {
        if (!refreshing.add(hostname)) return
        lookupPool.execute {
            try {
                remember(hostname, resolveFresh(hostname))
            } catch (_: Exception) {
                // Keep serving the cached answer.
            } finally {
                refreshing.remove(hostname)
            }
        }
    }

    private val dns = object : Dns {
        override fun lookup(hostname: String): List<InetAddress> {
            // Never send loopback / literal IPs through DoH.
            if (hostname == "localhost" || hostname == "127.0.0.1") return Dns.SYSTEM.lookup(hostname)
            val cached = answers[hostname]
            if (cached != null) {
                val age = System.currentTimeMillis() - cached.resolvedAt
                if (age < DNS_FRESH_MS) return cached.addresses
                if (age < DNS_STALE_MAX_MS) {
                    refreshInBackground(hostname)
                    return cached.addresses
                }
            }
            val fresh = resolveFresh(hostname)
            remember(hostname, fresh)
            return fresh
        }
    }

    init {
        // Open the DoH resolvers' own HTTPS connections while the app starts, so the first
        // provider request does not also pay their TLS handshake.
        lookupPool.execute {
            try { resolveFresh("raw.githubusercontent.com").also { remember("raw.githubusercontent.com", it) } } catch (_: Exception) {}
        }
    }

    private companion object {
        const val DNS_FRESH_MS = 5 * 60 * 1000L
        const val DNS_STALE_MAX_MS = 24 * 60 * 60 * 1000L
        const val DNS_CACHE_MAX_HOSTS = 512
        const val DOH_TIMEOUT_SECONDS = 6L
        const val TIMING_TAG = "K45Net"
    }

    /**
     * Per-request timing breakdown (DNS, connect, TLS, first byte, total) written to logcat
     * under the K45Net tag. Off unless enabled on the device with
     * `adb shell setprop log.tag.K45Net DEBUG`, so release builds pay nothing for it.
     */
    private val timingListener = EventListener.Factory { call ->
        if (!Log.isLoggable(TIMING_TAG, Log.DEBUG)) {
            return@Factory object : EventListener() {
                override fun connectFailed(call: Call, inetSocketAddress: InetSocketAddress, proxy: Proxy, protocol: Protocol?, ioe: java.io.IOException) {
                    forget(call.request().url.host)
                }
            }
        }
        object : EventListener() {
            val start = System.nanoTime()
            var dnsMs = -1L; var connectMs = -1L; var tlsMs = -1L; var headersMs = -1L
            var dnsStart = 0L; var connectStart = 0L; var tlsStart = 0L
            var reused = true
            var conn = "?"
            fun ms(from: Long) = (System.nanoTime() - from) / 1_000_000
            override fun dnsStart(call: Call, domainName: String) { dnsStart = System.nanoTime() }
            override fun dnsEnd(call: Call, domainName: String, inetAddressList: List<InetAddress>) { dnsMs = ms(dnsStart) }
            override fun connectStart(call: Call, inetSocketAddress: InetSocketAddress, proxy: Proxy) { reused = false; connectStart = System.nanoTime() }
            override fun connectEnd(call: Call, inetSocketAddress: InetSocketAddress, proxy: Proxy, protocol: Protocol?) { connectMs = ms(connectStart) }
            override fun secureConnectStart(call: Call) { tlsStart = System.nanoTime() }
            override fun secureConnectEnd(call: Call, handshake: Handshake?) { tlsMs = ms(tlsStart) }
            override fun responseHeadersEnd(call: Call, response: Response) { headersMs = ms(start) }
            override fun connectionAcquired(call: Call, connection: okhttp3.Connection) {
                conn = Integer.toHexString(System.identityHashCode(connection)) + "/" + connection.protocol()
            }
            fun report(outcome: String) {
                Log.d(TIMING_TAG, "$outcome ${call.request().method} ${call.request().url.host}${call.request().url.encodedPath.take(60)} " +
                    "total=${ms(start)}ms headers=${headersMs}ms dns=${dnsMs}ms connect=${connectMs}ms tls=${tlsMs}ms reused=$reused conn=$conn idle=${connectionPool.idleConnectionCount()}/${connectionPool.connectionCount()}")
            }
            override fun connectFailed(call: Call, inetSocketAddress: InetSocketAddress, proxy: Proxy, protocol: Protocol?, ioe: java.io.IOException) {
                forget(call.request().url.host)
            }
            override fun callEnd(call: Call) = report("ok")
            override fun callFailed(call: Call, ioe: java.io.IOException) = report("fail(${ioe.javaClass.simpleName})")
        }
    }

    /**
     * React Native's networking (provider axios/XHR), Expo's fetch (sandbox providers, the
     * pre-play server check, warm-up), react-native-video and the image loader each ask for
     * their own client. Building each from a fresh Builder gave every client its own TLS
     * socket factory, and OkHttp only shares a pooled connection between clients whose TLS
     * setup is the same object, so the same site was connected to once per client (seen on
     * the emulator: 14 idle connections in the pool, yet a provider request to a host the
     * warm-up had just connected to opened a new one). Deriving every client from one base
     * shares the TLS setup and therefore the connections; each still gets its own request
     * queue (Dispatcher) and cookie jar, as before.
     */
    private val baseClient: OkHttpClient by lazy {
        OkHttpClient.Builder()
            .eventListenerFactory(timingListener)
            .dns(dns)
            .connectionPool(connectionPool)
            .retryOnConnectionFailure(true)
            .connectTimeout(30, TimeUnit.SECONDS)
            .readTimeout(30, TimeUnit.SECONDS)
            .writeTimeout(30, TimeUnit.SECONDS)
            .build()
    }

    override fun createNewNetworkModuleClient(): OkHttpClient =
        baseClient.newBuilder()
            .dispatcher(Dispatcher())
            .cookieJar(ReactCookieJarContainer())
            .build()
}
