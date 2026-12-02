package expo.modules.guruvision

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.net.Uri
import android.util.AtomicFile
import android.util.Base64
import androidx.exifinterface.media.ExifInterface
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.label.ImageLabeling
import com.google.mlkit.vision.label.defaults.ImageLabelerOptions
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.tasks.vision.imageembedder.ImageEmbedder
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.util.UUID
import java.util.concurrent.TimeUnit
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.sqrt

class GuruVisionModule : Module() {
  private val engineHolder = lazy { GuruEngine(requireNotNull(appContext.reactContext).applicationContext) }
  private val engine by engineHolder

  override fun definition() = ModuleDefinition {
    Name("GuruVision")
    AsyncFunction("classify") { uri: String -> engine.classify(uri) }
    AsyncFunction("compare") { uri: String, references: List<String> -> engine.compare(uri, references) }
    AsyncFunction("importReferencePack") { uri: String, scope: String -> engine.importPack(uri, scope) }
    AsyncFunction("referenceStatus") { scope: String -> engine.status(scope) }
    AsyncFunction("rankReferences") { uri: String, scope: String -> engine.rankReferences(uri, scope) }
    AsyncFunction("learnReference") { uri: String, category: String, scope: String -> engine.learn(uri, category, scope) }
    AsyncFunction("clearReferences") { scope: String -> engine.clear(scope) }
    OnDestroy { if (engineHolder.isInitialized()) engine.close() }
  }

}

private class GuruEngine(private val context: Context) {
  private val categories = setOf("door","doorFrame","skirting","window","wall","ceiling","floor","lighting","electrics","heating","units","worktop","sink","oven","hob","extractor","fridge","washer","dishwasher","toilet","shower","bath","mirror","smoke","banister","overview")
  private val revision = "mediapipe-mobilenet-v3-small-f32-v1"
  private val embedderHolder = lazy { ImageEmbedder.createFromFile(context, "guru_mobilenet_v3_small.tflite") }
  private val embedder by embedderHolder
  private val labelerHolder = lazy { ImageLabeling.getClient(ImageLabelerOptions.Builder().setConfidenceThreshold(0.20f).build()) }
  private val labeler by labelerHolder
  private data class Sample(val category: String, val group: String, val full: FloatArray, val centre: FloatArray)
  private data class Hit(val category: String, val distance: Double, val groups: Int)
  private data class Index(val samples: MutableList<Sample>, val stats: JSONObject)
  private var cachedScope: String? = null
  private var cachedIndex: Index? = null

  private fun bytes(uri: String, limit: Int): ByteArray {
    val parsed = Uri.parse(uri)
    require(parsed.scheme == "file" || parsed.scheme == "content") { "Choose a local file." }
    val stream = context.contentResolver.openInputStream(parsed) ?: error("Unable to open selected file.")
    return stream.use { input ->
      val output = ByteArrayOutputStream()
      val buffer = ByteArray(16384)
      var total = 0
      while (true) {
        val n = input.read(buffer)
        if (n < 0) break
        total += n
        require(total <= limit) { "Selected file is too large." }
        output.write(buffer, 0, n)
      }
      require(total > 0) { "Selected file is empty." }
      output.toByteArray()
    }
  }

  private fun bitmap(data: ByteArray, size: Int = 448): Bitmap {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(data, 0, data.size, bounds)
    require(bounds.outWidth > 0 && bounds.outHeight > 0) { "Invalid photograph." }
    var sample = 1
    while (maxOf(bounds.outWidth,bounds.outHeight) / sample > size * 2) sample *= 2
    val options = BitmapFactory.Options().apply { inSampleSize = sample; inPreferredConfig = Bitmap.Config.ARGB_8888 }
    var image = BitmapFactory.decodeByteArray(data,0,data.size,options) ?: error("Unable to decode photograph.")
    val exif = runCatching { ExifInterface(ByteArrayInputStream(data)) }.getOrNull()
    val matrix = Matrix()
    if (exif?.isFlipped == true) matrix.postScale(-1f,1f)
    if ((exif?.rotationDegrees ?: 0) != 0) matrix.postRotate(exif!!.rotationDegrees.toFloat())
    if (!matrix.isIdentity) {
      val corrected = Bitmap.createBitmap(image,0,0,image.width,image.height,matrix,true)
      if (corrected !== image) image.recycle()
      image = corrected
    }
    val scale = minOf(1.0,size.toDouble()/maxOf(image.width,image.height))
    if (scale < 1) {
      val resized = Bitmap.createScaledBitmap(image,maxOf(1,(image.width*scale).toInt()),maxOf(1,(image.height*scale).toInt()),true)
      if (resized !== image) image.recycle()
      image = resized
    }
    return image
  }

  @Synchronized fun classify(uri: String): List<Map<String,Any>> {
    val image = bitmap(bytes(uri,30_000_000),768)
    try {
      return Tasks.await(labeler.process(InputImage.fromBitmap(image,0)),30,TimeUnit.SECONDS)
        .sortedByDescending { it.confidence }.take(30).map { mapOf("label" to it.text, "confidence" to it.confidence.toDouble()) }
    } finally { image.recycle() }
  }

  private fun vector(image: Bitmap): FloatArray {
    val mp = BitmapImageBuilder(image).build()
    val raw = try { embedder.embed(mp).embeddingResult().embeddings().first().floatEmbedding() } finally { mp.close() }
    require(raw.isNotEmpty() && raw.size <= 8192 && raw.all { it.isFinite() }) { "Invalid image embedding." }
    val magnitude = sqrt(raw.sumOf { (it*it).toDouble() })
    require(magnitude > 0 && magnitude.isFinite())
    return FloatArray(raw.size) { (raw[it]/magnitude).toFloat() }
  }

  private fun features(data: ByteArray, category: String = "", group: String = ""): Sample {
    val image = bitmap(data)
    val w = maxOf(1,(image.width*.6).toInt())
    val h = maxOf(1,(image.height*.6).toInt())
    val centre = Bitmap.createBitmap(image,(image.width-w)/2,(image.height-h)/2,w,h)
    try { return Sample(category,group,vector(image),vector(centre)) }
    finally { if (centre !== image) centre.recycle(); image.recycle() }
  }
  private fun distance(a: FloatArray,b: FloatArray): Double {
    if (a.size != b.size) return 2.0
    var dot = 0.0
    for (i in a.indices) dot += a[i].toDouble()*b[i].toDouble()
    return (1-dot).coerceIn(0.0,2.0)
  }
  private fun similarity(a: Sample,b: Sample) = .35*distance(a.full,b.full)+.65*distance(a.centre,b.centre)
  private fun rank(target: Sample,samples: List<Sample>): List<Hit> =
    samples.groupBy { it.category }.map { (category, entries) ->
      val ds = entries.groupBy { it.group }.values.map { group -> group.minOf { similarity(target,it) } }.sorted()
      Hit(category,.65*ds.first()+.35*(ds.getOrNull(1) ?: (ds.first()+.08)),ds.size)
    }.sortedWith(compareBy<Hit> { it.distance }.thenBy { it.category })

  private fun strong(hits: List<Hit>) = hits.size >= 2 && hits[0].groups >= 2 && hits[0].distance <= .27 && hits[1].distance-hits[0].distance >= .025
  private fun validated(stats: JSONObject) = stats.optInt("validation") >= 20 && stats.optInt("accepted") >= 8 && stats.optInt("acceptedCorrect").toDouble()/maxOf(1,stats.optInt("accepted")) >= .85
  private fun blank() = JSONObject().apply { listOf("references","categories","validation","correct","accepted","acceptedCorrect","learned").forEach { put(it,0) } }
  private fun info(stats: JSONObject): Map<String,Any> = stats.keys().asSequence().associateWith { stats.optInt(it) as Any } + mapOf("autoEligible" to validated(stats))
  private fun path(scope: String): AtomicFile {
    val id = UUID.fromString(scope).toString()
    val dir = File(context.noBackupFilesDir,"guru-private-references")
    require(dir.isDirectory || dir.mkdirs())
    return AtomicFile(File(dir,id+".json"))
  }
  private fun arr(v: FloatArray): JSONArray = JSONArray().apply { v.forEach { put(it.toDouble()) } }
  private fun floats(a: JSONArray): FloatArray {
    require(a.length() in 1..8192)
    return FloatArray(a.length()) { a.getDouble(it).toFloat() }.also { require(it.all { n -> n.isFinite() }) }
  }
  private fun read(scope: String): Index? {
    val file = path(scope)
    if (cachedScope == scope) return cachedIndex
    val json = try { JSONObject(String(file.readFully(),Charsets.UTF_8)) } catch (e: java.io.FileNotFoundException) { cachedScope=scope; cachedIndex=null; return null }
    require(json.getString("revision")==revision) { "The visual engine changed. Reimport your reference library." }
    val rows = json.getJSONArray("samples")
    require(rows.length()<=500)
    val samples = (0 until rows.length()).map { i ->
      val row=rows.getJSONObject(i)
      Sample(row.getString("category"),row.getString("group"),floats(row.getJSONArray("full")),floats(row.getJSONArray("centre")))
    }.toMutableList()
    return Index(samples,json.getJSONObject("stats")).also { cachedScope=scope; cachedIndex=it }
  }
  private fun save(scope: String,index: Index) {
    val rows=JSONArray()
    index.samples.forEach { rows.put(JSONObject().put("category",it.category).put("group",it.group).put("full",arr(it.full)).put("centre",arr(it.centre))) }
    val data=JSONObject().put("revision",revision).put("samples",rows).put("stats",index.stats).toString().toByteArray(Charsets.UTF_8)
    val file=path(scope)
    val out=file.startWrite()
    try { out.write(data); file.finishWrite(out) } catch (e: Exception) { file.failWrite(out); throw e }
    cachedScope=scope; cachedIndex=index
  }

  @Synchronized fun importPack(uri: String,scope: String): Map<String,Any> {
    path(scope)
    val pack=JSONObject(String(bytes(uri,20_000_000),Charsets.UTF_8))
    val rows=pack.getJSONArray("entries")
    require(pack.getString("format")=="in360view-guru-reference-v1" && rows.length() in 20..400) { "Invalid Guru reference library." }
    val training=mutableListOf<Sample>(); val validation=mutableListOf<Sample>()
    val trainGroups=mutableSetOf<String>(); val testGroups=mutableSetOf<String>()
    for (i in 0 until rows.length()) {
      val row=rows.getJSONObject(i)
      val category=row.getString("category"); val group=row.getString("group"); val split=row.getString("split")
      require(category in categories && group.matches(Regex("^[a-zA-Z0-9_-]{1,32}$")) && group!="manual" && split in setOf("reference","validation")) { "Invalid reference sample." }
      if (split=="reference") trainGroups.add(group) else testGroups.add(group)
    }
    require(trainGroups.intersect(testGroups).isEmpty()) { "Reference and validation properties must be separate." }
    for (i in 0 until rows.length()) {
      val row=rows.getJSONObject(i)
      val data=Base64.decode(row.getString("jpeg"),Base64.DEFAULT)
      require(data.size<=512_000)
      val sample=features(data,row.getString("category"),row.getString("group"))
      if (row.getString("split")=="reference") training.add(sample) else validation.add(sample)
    }
    require(training.size>=20) { "Not enough labelled reference photos." }
    var correct=0; var accepted=0; var acceptedCorrect=0
    for (sample in validation) {
      val hits=rank(sample,training)
      val match=hits.firstOrNull()?.category==sample.category
      if(match) correct++
      if(strong(hits)){accepted++; if(match) acceptedCorrect++}
    }
    val stats=blank().put("references",training.size).put("categories",training.map{it.category}.toSet().size).put("validation",validation.size).put("correct",correct).put("accepted",accepted).put("acceptedCorrect",acceptedCorrect)
    save(scope,Index(training,stats)); return info(stats)
  }

  @Synchronized fun status(scope: String): Map<String,Any> = info(read(scope)?.stats ?: blank())
  @Synchronized fun rankReferences(uri: String,scope: String): List<Map<String,Any>> {
    val index=read(scope) ?: return emptyList()
    if(index.samples.isEmpty()) return emptyList()
    val sample=features(bytes(uri,30_000_000))
    val hits=rank(sample,index.samples)
    val originals=rank(sample,index.samples.filter { it.group!="manual" })
    val allowed=validated(index.stats)&&strong(originals)&&hits.firstOrNull()?.category==originals.firstOrNull()?.category
    return hits.take(8).mapIndexed { i,h -> mapOf("category" to h.category,"distance" to h.distance,"groups" to h.groups,"eligible" to (i==0&&allowed)) }
  }

  @Synchronized fun learn(uri: String,category: String,scope: String): Map<String,Any> {
    require(category in categories) { "Choose a specific visual category." }
    val index=read(scope) ?: Index(mutableListOf(),blank())
    val sample=features(bytes(uri,30_000_000),category,"manual")
    index.samples.removeAll { it.group=="manual" && distance(it.full,sample.full)<.00001 && distance(it.centre,sample.centre)<.00001 }
    if(index.samples.count{it.group=="manual"}>=100) index.samples.removeAt(index.samples.indexOfFirst{it.group=="manual"})
    index.samples.add(sample)
    index.stats.put("learned",index.samples.count{it.group=="manual"}).put("categories",index.samples.map{it.category}.toSet().size)
    save(scope,index);return info(index.stats)
  }

  @Synchronized fun compare(uri: String,references: List<String>): List<Double> {
    val target=features(bytes(uri,30_000_000))
    return references.take(12).map { reference -> runCatching { similarity(target,features(bytes(reference,30_000_000))) }.getOrDefault(-1.0) }
  }
  @Synchronized fun clear(scope: String) {
    path(scope).delete()
    if(cachedScope==scope){cachedScope=null;cachedIndex=null}
  }
  @Synchronized fun close() { if(embedderHolder.isInitialized()) runCatching { embedder.close() }; if(labelerHolder.isInitialized()) runCatching { labeler.close() } }
}
