package expo.modules.reportpreview

import android.app.Dialog
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.view.Gravity
import android.view.ViewGroup
import android.widget.Button
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.util.concurrent.Executors
import kotlin.math.roundToInt

// Only the app's own cached preview can be opened; never share the report with another app.
class ReportPreviewModule : Module() {
  private var active: Dialog? = null

  override fun definition() = ModuleDefinition {
    Name("In360ReportPreview")
    AsyncFunction("openLocalPdf") { uri: String, promise: Promise -> open(uri, promise) }.runOnQueue(Queues.MAIN)
    OnDestroy { active?.let { dialog -> appContext.currentActivity?.runOnUiThread { dialog.dismiss() } } }
  }

  private fun open(uri: String, promise: Promise) {
    val activity = appContext.currentActivity
    if (activity == null || activity.isFinishing || activity.isDestroyed || active != null) {
      promise.reject("ERR_REPORT_PREVIEW_WINDOW", "The PDF preview is unavailable on this screen.", null)
      return
    }
    val file = runCatching {
      val parsed = Uri.parse(uri)
      require(parsed.scheme == "file" && parsed.authority.isNullOrEmpty())
      val f = File(requireNotNull(parsed.path)).canonicalFile
      require(f.path.startsWith(activity.cacheDir.canonicalPath + File.separator))
      require(f.name.matches(Regex("In360View-preview-[0-9]+\\.pdf")) && f.isFile)
      require(f.inputStream().use { stream ->
        val header = ByteArray(5)
        java.io.DataInputStream(stream).readFully(header)
        header.contentEquals("%PDF-".toByteArray())
      })
      f
    }.getOrElse {
      promise.reject("ERR_REPORT_PREVIEW_FILE", "The downloaded file is not a readable PDF.", null)
      return
    }
    val renderer = runCatching {
      val fd = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
      try { PdfRenderer(fd) } catch (error: Exception) { fd.close(); throw error }
    }.getOrElse {
      promise.reject("ERR_REPORT_PREVIEW_FILE", "Android could not read this PDF.", null)
      return
    }
    if (renderer.pageCount < 1) {
      renderer.close()
      promise.reject("ERR_REPORT_PREVIEW_FILE", "This PDF has no pages to preview.", null)
      return
    }
    val dialog = Dialog(activity, android.R.style.Theme_Material_Light_NoActionBar)
    val density = activity.resources.displayMetrics.density
    fun dp(value: Int) = (value * density).roundToInt()
    val root = LinearLayout(activity).apply {
      orientation = LinearLayout.VERTICAL
      setBackgroundColor(Color.rgb(241, 242, 247))
      setPadding(dp(8), dp(8), dp(8), dp(8))
    }
    val header = LinearLayout(activity).apply { gravity = Gravity.CENTER_VERTICAL }
    val title = TextView(activity).apply {
      text = "Report preview"; textSize = 20f; setTextColor(Color.rgb(16, 10, 67))
      setPadding(dp(8), 0, 0, 0)
    }
    val done = Button(activity).apply { text = "Done"; setOnClickListener { dialog.dismiss() } }
    header.addView(title, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
    header.addView(done)
    val pageView = ImageView(activity).apply { scaleType = ImageView.ScaleType.FIT_CENTER }
    val controls = LinearLayout(activity).apply { gravity = Gravity.CENTER }
    val label = TextView(activity).apply { gravity = Gravity.CENTER; setTextColor(Color.rgb(16, 10, 67)) }
    val prev = Button(activity).apply { text = "Previous" }
    val next = Button(activity).apply { text = "Next" }
    controls.addView(prev)
    controls.addView(label, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
    controls.addView(next)
    root.addView(header)
    root.addView(pageView, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
    root.addView(controls)
    val worker = Executors.newSingleThreadExecutor()
    var index = 0
    var request = 0
    var renderFailed = false
    var currentBitmap: Bitmap? = null
    fun render(target: Int) {
      if (target !in 0 until renderer.pageCount || !dialog.isShowing) return
      index = target
      val seq = ++request
      prev.isEnabled = index > 0
      next.isEnabled = index < renderer.pageCount - 1
      label.text = "${index + 1} / ${renderer.pageCount}"
      pageView.contentDescription = "Report page ${index + 1} of ${renderer.pageCount}"
      worker.execute {
        val result = runCatching {
          renderer.openPage(target).use { page ->
            val factor = minOf(2f, 2048f / page.width, 2048f / page.height)
            Bitmap.createBitmap((page.width * factor).roundToInt().coerceAtLeast(1),
              (page.height * factor).roundToInt().coerceAtLeast(1), Bitmap.Config.ARGB_8888).also { bitmap ->
              bitmap.eraseColor(Color.WHITE)
              try { page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY) }
              catch (error: Exception) { bitmap.recycle(); throw error }
            }
          }
        }
        activity.runOnUiThread {
          val freshBitmap = result.getOrNull()
          if (!dialog.isShowing || request != seq) freshBitmap?.recycle()
          else if (freshBitmap == null) { renderFailed = true; dialog.dismiss() }
          else {
            pageView.setImageBitmap(freshBitmap)
            currentBitmap?.recycle()
            currentBitmap = freshBitmap
          }
        }
      }
    }
    prev.setOnClickListener { render(index - 1) }
    next.setOnClickListener { render(index + 1) }
    dialog.setContentView(root)
    dialog.setOnDismissListener {
      active = null
      request++
      pageView.setImageDrawable(null)
      currentBitmap?.recycle()
      worker.execute { renderer.close() }
      worker.shutdown()
      if (renderFailed) promise.reject("ERR_REPORT_PREVIEW_FILE", "Android could not display this PDF. Use Download / share PDF.", null)
      else promise.resolve(true)
    }
    try {
      active = dialog
      dialog.show()
      dialog.window?.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
      render(0)
    } catch (error: Exception) {
      if (dialog.isShowing) { renderFailed = true; dialog.dismiss() }
      else {
        active = null
        worker.shutdown()
        renderer.close()
        promise.reject("ERR_REPORT_PREVIEW_WINDOW", "The PDF preview could not open.", error)
      }
    }
  }
}
