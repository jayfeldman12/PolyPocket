package expo.modules.polypocketnative

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.util.Base64
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/** Native helpers for PolyPocket. See docs/SPEC.md §7.1. */
class PolyPocketNativeModule : Module() {
  /** A "save as" in progress: the file to copy and who's waiting for the result. */
  private var pendingSave: Pair<File, Promise>? = null

  override fun definition() = ModuleDefinition {
    Name("PolyPocketNative")

    // Android's "save as" screen (ACTION_CREATE_DOCUMENT): the user names the file and picks
    // where it goes (Downloads, Drive, an SD card…), then we copy `sourceUri` there. Resolves
    // with the saved document's name, or null if they backed out.
    AsyncFunction("saveFileAs") { sourceUri: String, suggestedName: String, mimeType: String, promise: Promise ->
      val activity = appContext.currentActivity
        ?: throw CodedException("E_NO_ACTIVITY", "Can't show the save screen right now.", null)
      val source = File(Uri.parse(sourceUri).path ?: sourceUri)
      if (!source.exists()) throw CodedException("E_NO_FILE", "The file to save is missing.", null)
      pendingSave?.second?.resolve(null)
      pendingSave = source to promise
      val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
        addCategory(Intent.CATEGORY_OPENABLE)
        type = mimeType
        putExtra(Intent.EXTRA_TITLE, suggestedName)
      }
      activity.startActivityForResult(intent, SAVE_AS_REQUEST)
    }

    OnActivityResult { _, payload ->
      if (payload.requestCode != SAVE_AS_REQUEST) return@OnActivityResult
      val (source, promise) = pendingSave ?: return@OnActivityResult
      pendingSave = null
      val target = payload.data?.data
      if (payload.resultCode != Activity.RESULT_OK || target == null) {
        promise.resolve(null)
        return@OnActivityResult
      }
      try {
        val resolver = appContext.reactContext!!.contentResolver
        resolver.openOutputStream(target, "wt").use { out ->
          requireNotNull(out) { "Couldn't open the chosen location." }
          source.inputStream().use { it.copyTo(out) }
        }
        promise.resolve(target.lastPathSegment?.substringAfterLast('/') ?: source.name)
      } catch (e: Exception) {
        promise.reject(CodedException("E_SAVE_FAILED", e.message ?: "Couldn't save the file.", e))
      }
    }

    // Android excludes app data from backups via android:allowBackup="false"; nothing to do.
    Function("excludeFromBackup") { _: String -> false }

    // PBKDF2-HMAC-SHA256 over raw bytes (RFC 8018). Implemented directly on Mac so the
    // passphrase bytes are exactly what JS sent, with no provider-specific char encoding.
    AsyncFunction("pbkdf2Sha256") { passwordB64: String, saltB64: String, iterations: Int, keyLength: Int ->
      val password = Base64.decode(passwordB64, Base64.NO_WRAP)
      val salt = Base64.decode(saltB64, Base64.NO_WRAP)
      Base64.encodeToString(pbkdf2(password, salt, iterations, keyLength), Base64.NO_WRAP)
    }
  }

  companion object {
    private const val SAVE_AS_REQUEST = 0x5AFE
  }

  private fun pbkdf2(password: ByteArray, salt: ByteArray, iterations: Int, keyLength: Int): ByteArray {
    val mac = Mac.getInstance("HmacSHA256")
    // An empty key is invalid for SecretKeySpec; HMAC treats an empty key as one zero byte block.
    mac.init(SecretKeySpec(if (password.isEmpty()) ByteArray(1) else password, "HmacSHA256"))
    val hLen = mac.macLength
    val blocks = (keyLength + hLen - 1) / hLen
    val out = ByteArray(keyLength)
    for (block in 1..blocks) {
      mac.update(salt)
      mac.update(byteArrayOf((block ushr 24).toByte(), (block ushr 16).toByte(), (block ushr 8).toByte(), block.toByte()))
      var u = mac.doFinal()
      val t = u.copyOf()
      for (i in 1 until iterations) {
        u = mac.doFinal(u)
        for (j in t.indices) t[j] = (t[j].toInt() xor u[j].toInt()).toByte()
      }
      val offset = (block - 1) * hLen
      System.arraycopy(t, 0, out, offset, minOf(hLen, keyLength - offset))
    }
    return out
  }
}
