package com.vega

import android.os.Build
import android.view.Display
import android.view.View
import android.view.ViewGroup
import androidx.media3.exoplayer.ExoPlayer
import com.brentvatne.exoplayer.ReactExoplayerView
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.*
import com.facebook.react.uimanager.UIManagerHelper
import com.facebook.react.uimanager.ViewManager

class VideoDecoderModule(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    override fun getName() = "VideoDecoder"
    private fun findVideo(view: View?): ReactExoplayerView? {
        if (view is ReactExoplayerView) return view
        if (view is ViewGroup) for (i in 0 until view.childCount) findVideo(view.getChildAt(i))?.let { return it }
        return null
    }
    private fun video(tag: Int) = findVideo(UIManagerHelper.getUIManagerForReactTag(reactApplicationContext, tag)?.resolveView(tag))
    @ReactMethod fun getStatus(tag: Int, promise: Promise) {
        UiThreadUtil.runOnUiThread {
            try { promise.resolve(video(tag)?.videoDecoderStatus) }
            catch (error: Exception) { promise.reject("DECODER_STATUS", error.message, error) }
        }
    }
    // ---- Frame-rate matching (Android TV) ---------------------------------
    // Films are 23.976/24/25 fps while TVs usually run at 60 Hz, which makes
    // pans judder (3:2 pull-down). Like Netflix/Hotstar, switch the display to
    // a refresh rate that is a whole multiple of the video's frame rate (same
    // resolution), and switch back when playback ends.

    private fun exoPlayer(view: ReactExoplayerView): ExoPlayer? = try {
        val field = ReactExoplayerView::class.java.getDeclaredField("player")
        field.isAccessible = true
        field.get(view) as? ExoPlayer
    } catch (_: Throwable) { null }

    /** Lowest refresh rate (same resolution) that is a whole multiple of fps; null if none. */
    private fun pickMode(modes: List<Display.Mode>, fps: Float): Display.Mode? =
        modes.filter { mode ->
            val ratio = mode.refreshRate / fps
            val whole = Math.round(ratio)
            whole >= 1 && Math.abs(ratio - whole) < 0.01f
        }.minByOrNull { it.refreshRate }

    @ReactMethod fun matchFrameRate(promise: Promise) {
        UiThreadUtil.runOnUiThread {
            try {
                val activity = reactApplicationContext.currentActivity
                if (activity == null || Build.VERSION.SDK_INT < 23) { promise.resolve(null); return@runOnUiThread }
                // The playing video on screen (one player at a time on TV).
                val view = findVideo(activity.window.decorView)
                val fps = view?.let { exoPlayer(it)?.videoFormat?.frameRate } ?: -1f
                if (fps <= 0f) { promise.resolve(null); return@runOnUiThread }
                @Suppress("DEPRECATION")
                val display = activity.windowManager.defaultDisplay
                val current = display.mode
                val sameSize = display.supportedModes.filter {
                    it.physicalWidth == current.physicalWidth && it.physicalHeight == current.physicalHeight
                }
                val result = Arguments.createMap()
                result.putDouble("fps", fps.toDouble())
                val currentRatio = current.refreshRate / fps
                val alreadyMatched = Math.round(currentRatio) >= 1 &&
                    Math.abs(currentRatio - Math.round(currentRatio)) < 0.01f
                val best = if (alreadyMatched) current else pickMode(sameSize, fps)
                if (best != null && best.modeId != current.modeId) {
                    val attrs = activity.window.attributes
                    attrs.preferredDisplayModeId = best.modeId
                    activity.window.attributes = attrs
                }
                result.putDouble("refreshRate", (best ?: current).refreshRate.toDouble())
                result.putBoolean("switched", best != null && best.modeId != current.modeId)
                promise.resolve(result)
            } catch (error: Exception) { promise.reject("FRAME_RATE", error.message, error) }
        }
    }

    @ReactMethod fun resetFrameRate() {
        UiThreadUtil.runOnUiThread {
            try {
                val activity = reactApplicationContext.currentActivity ?: return@runOnUiThread
                if (Build.VERSION.SDK_INT < 23) return@runOnUiThread
                val attrs = activity.window.attributes
                if (attrs.preferredDisplayModeId != 0) {
                    attrs.preferredDisplayModeId = 0
                    activity.window.attributes = attrs
                }
            } catch (_: Exception) {}
        }
    }

    @ReactMethod fun setMode(tag: Int, mode: String, promise: Promise) {
        UiThreadUtil.runOnUiThread {
            try {
                val view = video(tag) ?: throw IllegalStateException("Video player is unavailable")
                val restarting = view.setVideoDecoderMode(mode)
                val status = view.videoDecoderStatus
                status.putBoolean("restarting", restarting)
                promise.resolve(status)
            } catch (error: Exception) { promise.reject("DECODER_UNAVAILABLE", error.message, error) }
        }
    }
}

class VideoDecoderPackage : ReactPackage {
    override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> = listOf(VideoDecoderModule(context))
    override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
