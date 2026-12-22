package com.vega

import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMuxer
import android.net.Uri
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.File
import java.nio.ByteBuffer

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
