package com.bumojasik.app.media

import android.content.Context
import android.net.Uri
import java.io.File

/**
 * 앱 전용 family-media-cache/ 디렉터리 및 경로 탈출 방지 가드.
 * - 모든 임시 음성(.m4a)·사진(.jpg)·재생 캐시 파일은 이 서브디렉터리 안에서만 생성·삭제한다.
 * - 상위 경로 이동(..), 심볼릭 링크 탈출, 서브디렉터리 외부 경로는 전부 거부한다.
 */
internal object MediaCacheGuard {
  const val SUBDIR = "family-media-cache"

  fun cacheDir(context: Context): File {
    val dir = File(context.cacheDir, SUBDIR)
    if (!dir.exists()) {
      dir.mkdirs()
    }
    return dir
  }

  fun resolveScopedFile(context: Context, rawUri: String): File? {
    val trimmed = rawUri.trim()
    if (trimmed.isEmpty() || trimmed.contains('\u0000') || trimmed.contains("..") || trimmed.contains('\\')) {
      return null
    }
    val parsed =
      if (trimmed.startsWith("file://")) {
        val uri = Uri.parse(trimmed)
        if (uri.scheme != "file") return null
        val path = uri.path ?: return null
        File(path)
      } else {
        return null
      }

    val rootCanonical = cacheDir(context).canonicalFile
    val targetCanonical = parsed.canonicalFile
    val rootPath = rootCanonical.toPath()
    val targetPath = targetCanonical.toPath()
    if (targetPath == rootPath || !targetPath.startsWith(rootPath)) {
      return null
    }
    // 캐시 서브디렉터리 바로 아래 일반 파일만 허용(중첩 디렉터리 삭제 금지)
    if (targetCanonical.parentFile?.canonicalFile != rootCanonical) {
      return null
    }
    return targetCanonical
  }

  fun deleteScopedFile(context: Context, rawUri: String): Boolean {
    val target = resolveScopedFile(context, rawUri) ?: return false
    if (!target.exists()) {
      return true
    }
    if (!target.isFile) {
      return false
    }
    return target.delete()
  }
}
