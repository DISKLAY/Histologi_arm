package com.disklay.pdfworkbench;

import android.os.Bundle;
import android.util.Log;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;

import androidx.webkit.Profile;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;

import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

public class MainActivity extends BridgeActivity {
    private static final String APP_ORIGIN = "https://localhost";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (bridge == null || bridge.getWebView() == null) {
            Log.e("PDFWorkbench", "Capacitor bridge or WebView failed to initialize.");
            return;
        }

        WebView webView = bridge.getWebView();
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)
                || !WebViewFeature.isFeatureSupported(WebViewFeature.CROSS_ORIGIN_ISOLATED_ALLOWLIST)) {
            Log.e("PDFWorkbench", "Android System WebView lacks the required cross-origin isolation API. Update Android System WebView.");
            return;
        }

        try {
            Profile profile = WebViewCompat.getProfile(webView);
            profile.setCrossOriginIsolatedAllowlist(Collections.singleton(APP_ORIGIN));
        } catch (RuntimeException error) {
            Log.e("PDFWorkbench", "Could not trust the local application origin.", error);
            return;
        }

        webView.setWebViewClient(new BridgeWebViewClient(bridge) {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                WebResourceResponse response = super.shouldInterceptRequest(view, request);
                String origin = request.getUrl().getScheme() + "://" + request.getUrl().getAuthority();
                if (response == null || !APP_ORIGIN.equals(origin)) return response;

                Map<String, String> headers = new HashMap<>();
                if (response.getResponseHeaders() != null) headers.putAll(response.getResponseHeaders());
                headers.put("Cross-Origin-Opener-Policy", "same-origin");
                headers.put("Cross-Origin-Embedder-Policy", "require-corp");
                headers.put("Cross-Origin-Resource-Policy", "same-origin");
                headers.put("Document-Isolation-Policy", "isolate-and-require-corp");

                String path = request.getUrl().getPath();
                if (path.endsWith(".wasm")) headers.put("Content-Type", "application/wasm");
                if (path.endsWith(".wasm") || path.endsWith(".data")) headers.put("Content-Encoding", "br");

                return new WebResourceResponse(
                        response.getMimeType(), response.getEncoding(), response.getStatusCode(),
                        response.getReasonPhrase(), headers, response.getData()
                );
            }
        });

        // The allowlist must be active before the document is initialized.
        webView.post(webView::reload);
    }
}
