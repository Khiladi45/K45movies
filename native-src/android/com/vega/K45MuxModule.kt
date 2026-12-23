package com.vega

import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMuxer
import android.net.Uri
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.modules.network.OkHttpClientProvider
import okhttp3.Call
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.io.IOException
import java.io.OutputStream
import java.nio.ByteBuffer
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * Joins a video-only file and an audio-only file into one MP4, without
 * re-encoding. Downloads need it because many sources keep audio apart from
 * video: HLS with an EXT-X-MEDIA audio rendition (NetMirror and others) and
 * YouTube's 720p+ adaptive MP4s. Inputs may be MPEG-TS (concatenated HLS
 * segments) or MP4; Android's own extractor and muxer do the work.
 */
class K45MuxModule(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    override fun getName() = "K45Mux"

    private val appendExecutor = java.util.concurrent.Executors.newSingleThreadExecutor()

    private fun pathOf(uri: String): String =
        if (uri.startsWith("file://")) Uri.parse(uri).path ?: uri.removePrefix("file://") else uri

    @ReactMethod
    fun mux(videoUri: String, audioUri: String, outputUri: String, promise: Promise) {
        Thread {
            try {
                promise.resolve(muxFiles(pathOf(videoUri), pathOf(audioUri), pathOf(outputUri)))
            } catch (error: Throwable) {
                File(pathOf(outputUri)).delete()
                promise.reject("MUX_FAILED", error.message ?: error.toString(), error)
            }
        }.apply { name = "K45Mux" }.start()
    }

    /**
     * Appends `sourceUri` to the end of `targetUri` and deletes the source.
     * Joining downloaded pieces here keeps multi-megabyte copies off the JS
     * thread (a 10 MB piece copied through JS froze the UI for a moment).
     */
    @ReactMethod
    fun appendFile(sourceUri: String, targetUri: String, promise: Promise) {
        appendExecutor.execute {
            try {
                val source = File(pathOf(sourceUri))
                val target = File(pathOf(targetUri))
                var copied = 0L
                java.io.FileInputStream(source).channel.use { input ->
                    java.io.FileOutputStream(target, true).channel.use { output ->
                        val size = input.size()
                        while (copied < size) {
                            copied += input.transferTo(copied, size - copied, output)
                        }
                    }
                }
                source.delete()
                promise.resolve(copied.toDouble())
            } catch (error: Throwable) {
                promise.reject("APPEND_FAILED", error.message ?: error.toString(), error)
            }
        }
    }

    // ── Downloads ─────────────────────────────────────────────────────────
    //
    // expo-file-system builds a plain OkHttp client for its downloads, which
    // skips K45DohOkHttpFactory. Hosts that ISPs block at the DNS level then
    // play fine but fail to download. This uses the shared client instead.

    private class Transfer {
        @Volatile var cancelled = false
        @Volatile var call: Call? = null
    }

    /** A failure that a new attempt cannot fix. */
    private class FatalDownload(message: String) : IOException(message)

    private val downloadExecutor = Executors.newCachedThreadPool()
    private val transfers = ConcurrentHashMap<String, Transfer>()

    private val downloadClient: OkHttpClient by lazy {
        OkHttpClientProvider.getOkHttpClient().newBuilder()
            .cache(null)
            .connectTimeout(20, TimeUnit.SECONDS)
            .readTimeout(45, TimeUnit.SECONDS)
            .callTimeout(0, TimeUnit.SECONDS)
            .retryOnConnectionFailure(true)
            .build()
    }

    /**
     * Saves `url` to `destUri` (file:// or content://). Emits
     * "K45DownloadProgress" {id, written, total} and continues from where it
     * stopped when a connection drops and the server supports ranges.
     */
    @ReactMethod
    fun download(id: String, url: String, headers: ReadableMap, destUri: String, promise: Promise) {
        val transfer = Transfer()
        transfers[id] = transfer
        val headerMap = HashMap<String, String>()
        for ((key, value) in headers.toHashMap()) {
            if (value != null && !key.equals("range", true) && !key.equals("accept-encoding", true)) {
                headerMap[key] = value.toString()
            }
        }
        downloadExecutor.execute {
            try {
                val size = openOutput(destUri).use { runTransfer(id, url, headerMap, it, transfer) }
                promise.resolve(size.toDouble())
            } catch (error: Throwable) {
                if (transfer.cancelled) promise.reject("DOWNLOAD_CANCELLED", "Download cancelled", error)
                else promise.reject("DOWNLOAD_FAILED", error.message ?: error.toString(), error)
            } finally {
                transfers.remove(id, transfer)
            }
        }
    }

    @ReactMethod
    fun cancelDownload(id: String) {
        transfers[id]?.let {
            it.cancelled = true
            it.call?.cancel()
        }
    }

    private fun openOutput(destUri: String): OutputStream {
        if (destUri.startsWith("content://")) {
            return reactApplicationContext.contentResolver.openOutputStream(Uri.parse(destUri), "wt")
                ?: throw FatalDownload("The selected folder cannot be written to")
        }
        val file = File(pathOf(destUri))
        file.parentFile?.mkdirs()
        return java.io.FileOutputStream(file, false)
    }

    private fun runTransfer(
        id: String, url: String, headers: Map<String, String>, output: OutputStream, transfer: Transfer,
    ): Long {
        var written = 0L
        var total = -1L
        var failures = 0
        var lastEmit = 0L
        val buffer = ByteArray(256 * 1024)
        while (true) {
            if (transfer.cancelled) throw IOException("Download cancelled")
            val before = written
            try {
                val request = Request.Builder().url(url).apply {
                    headers.forEach { (key, value) -> header(key, value) }
                    // Without this OkHttp unzips on the fly and hides the length.
                    header("Accept-Encoding", "identity")
                    if (written > 0) header("Range", "bytes=$written-")
                }.build()
                val call = downloadClient.newCall(request)
                transfer.call = call
                if (transfer.cancelled) call.cancel()
                call.execute().use { response ->
                    val code = response.code
                    if (written > 0 && code == 416 && total in 1..written) return written
                    if (!response.isSuccessful) {
                        val message = "The server refused the download (HTTP $code)"
                        if (code in 400..499 && code != 408 && code != 425 && code != 429) throw FatalDownload(message)
                        throw IOException(message)
                    }
                    if (written > 0 && code != 206) {
                        throw FatalDownload("The connection dropped and this server cannot resume")
                    }
                    val body = response.body ?: throw IOException("The server sent an empty reply")
                    if (written == 0L && body.contentType()?.subtype?.contains("html", true) == true) {
                        throw FatalDownload("This server sent a web page instead of a video")
                    }
                    val length = body.contentLength()
                    if (length >= 0) total = written + length
                    body.byteStream().use { input ->
                        while (true) {
                            val read = input.read(buffer)
                            if (read < 0) break
                            output.write(buffer, 0, read)
                            written += read
                            val now = System.currentTimeMillis()
                            if (now - lastEmit > 300) {
                                lastEmit = now
                                emitProgress(id, written, total)
                            }
                        }
                    }
                }
                if (total > 0 && written < total) throw IOException("The connection closed early")
                output.flush()
                emitProgress(id, written, written)
                return written
            } catch (error: IOException) {
                if (transfer.cancelled || error is FatalDownload) throw error
                failures = if (written > before) 1 else failures + 1
                if (failures >= 4) throw error
                Thread.sleep(700L * failures)
            }
        }
    }

    private fun emitProgress(id: String, written: Long, total: Long) {
        reactApplicationContext.emitDeviceEvent("K45DownloadProgress", Arguments.createMap().apply {
            putString("id", id)
            putDouble("written", written.toDouble())
            putDouble("total", total.toDouble())
        })
    }

    private class Source(val extractor: MediaExtractor, val track: Int, val maxSample: Int) {
        var outTrack = -1
        var done = false
    }

    private fun open(path: String, mimePrefix: String): Source {
        val extractor = MediaExtractor()
        extractor.setDataSource(path)
        for (i in 0 until extractor.trackCount) {
            val format = extractor.getTrackFormat(i)
            val mime = format.getString(MediaFormat.KEY_MIME) ?: continue
            if (mime.startsWith(mimePrefix)) {
                extractor.selectTrack(i)
                val max = if (format.containsKey(MediaFormat.KEY_MAX_INPUT_SIZE))
                    format.getInteger(MediaFormat.KEY_MAX_INPUT_SIZE) else 0
                return Source(extractor, i, max)
            }
        }
        extractor.release()
        throw IllegalStateException("No ${mimePrefix.trimEnd('/')} track found in the downloaded file")
    }

    private fun muxFiles(videoPath: String, audioPath: String, outputPath: String): Double {
        val video = open(videoPath, "video/")
        val audio = try { open(audioPath, "audio/") } catch (e: Throwable) { video.extractor.release(); throw e }
        val sources = listOf(video, audio)
        File(outputPath).delete()
        val muxer = MediaMuxer(outputPath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
        var started = false
        try {
            for (source in sources) {
                source.outTrack = muxer.addTrack(source.extractor.getTrackFormat(source.track))
            }
            // HLS timestamps rarely start at zero; shift both tracks by the
            // same amount so they stay in sync and the file starts at 0.
            val base = sources.minOf { it.extractor.sampleTime.coerceAtLeast(0L) }
            muxer.start()
            started = true

            val buffer = ByteBuffer.allocateDirect(
                maxOf(sources.maxOf { it.maxSample }, 8 * 1024 * 1024)
            )
            val info = MediaCodec.BufferInfo()
            var lastUs = 0L
            // Interleave by timestamp so the MP4 plays smoothly while seeking.
            while (true) {
                val next = sources.filter { !it.done }.minByOrNull { it.extractor.sampleTime } ?: break
                buffer.clear()
                val size = next.extractor.readSampleData(buffer, 0)
                if (size < 0) {
                    next.done = true
                    continue
                }
                val time = (next.extractor.sampleTime - base).coerceAtLeast(0L)
                val flags = if (next.extractor.sampleFlags and MediaExtractor.SAMPLE_FLAG_SYNC != 0)
                    MediaCodec.BUFFER_FLAG_KEY_FRAME else 0
                info.set(0, size, time, flags)
                muxer.writeSampleData(next.outTrack, buffer, info)
                if (time > lastUs) lastUs = time
                if (!next.extractor.advance()) next.done = true
            }
            started = false
            muxer.stop()
            if (lastUs <= 0L) throw IllegalStateException("The downloaded tracks contain no media")
            return lastUs / 1_000_000.0
        } finally {
            if (started) {
                try { muxer.stop() } catch (_: Throwable) {}
            }
            try { muxer.release() } catch (_: Throwable) {}
            sources.forEach { it.extractor.release() }
        }
    }
}
