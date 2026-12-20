import React, { useRef, useState, useEffect, useCallback } from "react";
import {
  SafeAreaView,
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  Platform,
  BackHandler,
  ActivityIndicator,
  Linking,
  StatusBar as RNStatusBar,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { WebView } from "react-native-webview";

/** Canlı site — Google/Facebook/Instagram OAuth bu adreste tamamlanır */
const SITE_URL = "https://www.tedarikci.org.tr";

/**
 * Varsayılan WebView UA’sında "wv" olduğu için Google girişi engellenebiliyor.
 * Mobil Chrome / Safari ile uyumlu UA kullanıyoruz (OAuth ve çerezler için).
 */
const MOBILE_USER_AGENT =
  Platform.OS === "android"
    ? "Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36"
    : "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0.6099.119 Mobile/15E148 Safari/604.1";

function isExternalUrl(url) {
  if (!url) return false;
  const lower = url.toLowerCase();
  return (
    lower.startsWith("tel:") ||
    lower.startsWith("mailto:") ||
    lower.startsWith("sms:") ||
    lower.startsWith("whatsapp:") ||
    lower.startsWith("intent:") ||
    lower.startsWith("https://wa.me/") ||
    lower.startsWith("https://api.whatsapp.com/")
  );
}

export default function App() {
  const webRef = useRef(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadProgress, setLoadProgress] = useState(0);

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (canGoBack && webRef.current) {
        webRef.current.goBack();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [canGoBack]);

  const handleShouldStartLoad = useCallback((request) => {
    const url = request?.url || "";
    if (isExternalUrl(url)) {
      Linking.openURL(url).catch(() => {});
      return false;
    }
    return true;
  }, []);

  const handleOpenWindow = useCallback((syntheticEvent) => {
    const targetUrl = syntheticEvent?.nativeEvent?.targetUrl;
    if (!targetUrl) return;
    if (isExternalUrl(targetUrl)) {
      Linking.openURL(targetUrl).catch(() => {});
      return;
    }
    if (webRef.current) {
      webRef.current.injectJavaScript(`window.location.href = ${JSON.stringify(targetUrl)}; true;`);
    }
  }, []);

  const handleGoBack = useCallback(() => {
    if (canGoBack && webRef.current) {
      webRef.current.goBack();
    }
  }, [canGoBack]);

  const handleReload = useCallback(() => {
    setHasError(false);
    setIsLoading(true);
    if (webRef.current) {
      webRef.current.reload();
    }
  }, []);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />

      {/* Üst kontrol çubuğu: Geri + Başlık + Yükle/Yenile */}
      <View style={styles.topBar}>
        <TouchableOpacity
          style={[styles.topBtn, !canGoBack && styles.topBtnDisabled]}
          onPress={handleGoBack}
          disabled={!canGoBack}
          activeOpacity={0.7}
        >
          <Text style={[styles.topBtnText, !canGoBack && styles.topBtnTextDisabled]}>← Geri</Text>
        </TouchableOpacity>

        <Text style={styles.topTitle} numberOfLines={1}>
          Kurumsal Tedarikçi
        </Text>

        <TouchableOpacity
          style={styles.reloadBtn}
          onPress={handleReload}
          activeOpacity={0.7}
        >
          {isLoading ? (
            <ActivityIndicator size="small" color="#4f46e5" />
          ) : (
            <Text style={styles.reloadBtnText}>↻ Yenile</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* İnce yükleme çubuğu */}
      {isLoading && (
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${Math.max(12, Math.round(loadProgress * 100))}%` }]} />
        </View>
      )}

      <View style={styles.webviewContainer}>
        {hasError ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorTitle}>Bağlantı Kurulamadı</Text>
            <Text style={styles.errorDesc}>
              İnternet bağlantınızı kontrol edip tekrar deneyin.
            </Text>
            <TouchableOpacity style={styles.retryBtn} onPress={handleReload} activeOpacity={0.8}>
              <Text style={styles.retryBtnText}>Tekrar Dene</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <WebView
            ref={webRef}
            source={{ uri: SITE_URL }}
            userAgent={MOBILE_USER_AGENT}
            javaScriptEnabled
            domStorageEnabled
            sharedCookiesEnabled
            thirdPartyCookiesEnabled={Platform.OS === "android"}
            setSupportMultipleWindows
            javaScriptCanOpenWindowsAutomatically
            mixedContentMode="compatibility"
            allowsBackForwardNavigationGestures
            allowsInlineMediaPlayback
            pullToRefreshEnabled
            startInLoadingState
            renderLoading={() => (
              <View style={styles.loading}>
                <ActivityIndicator size="large" color="#4f46e5" />
                <Text style={styles.loadingText}>Yükleniyor...</Text>
              </View>
            )}
            onLoadStart={() => {
              setIsLoading(true);
              setHasError(false);
            }}
            onLoadProgress={({ nativeEvent }) => {
              setLoadProgress(nativeEvent?.progress ?? 0);
            }}
            onLoadEnd={() => {
              setIsLoading(false);
              setLoadProgress(1);
            }}
            onError={() => {
              setIsLoading(false);
              setHasError(true);
            }}
            onNavigationStateChange={(nav) => {
              setCanGoBack(nav.canGoBack === true);
            }}
            onShouldStartLoadWithRequest={handleShouldStartLoad}
            onOpenWindow={handleOpenWindow}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#ffffff",
    paddingTop: Platform.OS === "android" ? RNStatusBar.currentHeight || 0 : 0,
  },
  topBar: {
    height: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    backgroundColor: "#ffffff",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  topBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "#f1f5f9",
    minWidth: 72,
    alignItems: "center",
  },
  topBtnDisabled: {
    backgroundColor: "#f8fafc",
  },
  topBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0f172a",
  },
  topBtnTextDisabled: {
    color: "#cbd5e1",
  },
  topTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 14,
    fontWeight: "700",
    color: "#0f172a",
    marginHorizontal: 8,
  },
  reloadBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "#eef2ff",
    minWidth: 72,
    alignItems: "center",
    justifyContent: "center",
  },
  reloadBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#4f46e5",
  },
  progressTrack: {
    height: 3,
    backgroundColor: "#e2e8f0",
    width: "100%",
  },
  progressFill: {
    height: "100%",
    backgroundColor: "#4f46e5",
  },
  webviewContainer: {
    flex: 1,
  },
  loading: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#ffffff",
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
    color: "#64748b",
    fontWeight: "600",
  },
  errorBox: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 28,
    backgroundColor: "#f8fafc",
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#0f172a",
    marginBottom: 8,
  },
  errorDesc: {
    fontSize: 14,
    color: "#64748b",
    textAlign: "center",
    marginBottom: 20,
    lineHeight: 20,
  },
  retryBtn: {
    backgroundColor: "#4f46e5",
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  retryBtnText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "700",
  },
});
