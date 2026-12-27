package com.lukidigitalvision.studio;

import android.app.Activity;
import android.os.Bundle;
import android.graphics.Color;
import android.view.Gravity;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout;

public class MainActivity extends Activity {
    private WebView webView;
    private SwipeRefreshLayout refreshLayout;
    private TextView modeLabel;
    private Button creatorTab, adsTab;
    private boolean desktopMode;
    private static final String CREATOR_URL = "https://lukiirwansyah76-bot.github.io/ldv-creator-network/";
    private static final String ADS_URL = "https://lukiirwansyah76-bot.github.io/ldv-ads/";

    private int dp(float value) {
        return (int)(value * getResources().getDisplayMetrics().density + 0.5f);
    }

    private Button makeButton(String label) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(12);
        b.setTextColor(Color.WHITE);
        b.setMinWidth(0);
        b.setMinimumWidth(0);
        b.setMinHeight(dp(38));
        b.setMinimumHeight(dp(38));
        b.setPadding(dp(8), 0, dp(8), 0);
        b.setBackgroundTintList(android.content.res.ColorStateList.valueOf(Color.rgb(47, 72, 77)));
        return b;
    }

    private void updateModeLabel() {
        if (modeLabel != null) modeLabel.setText(desktopMode ? "DESKTOP" : "MOBILE");
    }

    private void updateTabs(String url) {
        boolean ads = url != null && url.startsWith(ADS_URL);
        if (creatorTab != null) creatorTab.setBackgroundTintList(android.content.res.ColorStateList.valueOf(
            ads ? Color.rgb(47,72,77) : Color.rgb(145,105,43)));
        if (adsTab != null) adsTab.setBackgroundTintList(android.content.res.ColorStateList.valueOf(
            ads ? Color.rgb(145,105,43) : Color.rgb(47,72,77)));
    }

    private void applyViewMode(boolean reload) {
        WebSettings s = webView.getSettings();
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(desktopMode);
        updateModeLabel();
        if (desktopMode) {
            String js = "(function(){var m=document.querySelector('meta[name=viewport]');" +
                "if(!m){m=document.createElement('meta');m.name='viewport';document.head.appendChild(m);}" +
                "m.setAttribute('content','width=1024, initial-scale=1, minimum-scale=0.5, maximum-scale=3, user-scalable=yes');})();";
            webView.evaluateJavascript(js, null);
        }
        if (reload) webView.reload();
    }

    private void openSection(String url) {
        if (webView != null) {
            updateTabs(url);
            webView.loadUrl(url);
        }
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(Color.rgb(24,39,43));
        getWindow().setNavigationBarColor(Color.rgb(24,39,43));
        desktopMode = getPreferences(MODE_PRIVATE).getBoolean("desktop_mode", false);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.rgb(24,39,43));

        LinearLayout toolbar = new LinearLayout(this);
        toolbar.setOrientation(LinearLayout.HORIZONTAL);
        toolbar.setGravity(Gravity.CENTER_VERTICAL);
        toolbar.setPadding(dp(8), dp(5), dp(8), dp(5));
        toolbar.setBackgroundColor(Color.rgb(18,34,39));

        TextView brand = new TextView(this);
        brand.setText("LDV STUDIO");
        brand.setTextColor(Color.rgb(238,211,157));
        brand.setTextSize(16);
        brand.setTypeface(null, android.graphics.Typeface.BOLD);
        toolbar.addView(brand, new LinearLayout.LayoutParams(0, dp(42), 1));

        Button mobile = makeButton("Mobile");
        Button desktop = makeButton("Desktop");
        modeLabel = new TextView(this);
        modeLabel.setTextColor(Color.WHITE);
        modeLabel.setTextSize(10);
        modeLabel.setPadding(dp(5), 0, dp(5), 0);
        toolbar.addView(mobile);
        toolbar.addView(desktop);
        root.addView(toolbar, new LinearLayout.LayoutParams(-1, dp(52)));

        LinearLayout navigation = new LinearLayout(this);
        navigation.setOrientation(LinearLayout.HORIZONTAL);
        navigation.setGravity(Gravity.CENTER);
        navigation.setPadding(dp(8), dp(4), dp(8), dp(4));
        navigation.setBackgroundColor(Color.rgb(18,34,39));
        creatorTab = makeButton("Creator Network");
        adsTab = makeButton("Ads Studio");
        navigation.addView(creatorTab, new LinearLayout.LayoutParams(0, dp(40), 1));
        navigation.addView(adsTab, new LinearLayout.LayoutParams(0, dp(40), 1));
        root.addView(navigation, new LinearLayout.LayoutParams(-1, dp(48)));

        refreshLayout = new SwipeRefreshLayout(this);
        refreshLayout.setColorSchemeColors(Color.rgb(0,190,170), Color.rgb(80,190,255));
        webView = new WebView(this);
        webView.setBackgroundColor(Color.rgb(24,39,43));
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setLoadsImagesAutomatically(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(desktopMode);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setTextZoom(100);
        settings.setDefaultTextEncodingName("UTF-8");
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);

        webView.setWebViewClient(new WebViewClient() {
            @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                updateTabs(url);
            }
            @Override public void onPageFinished(WebView view, String url) {
                if (desktopMode) {
                    view.evaluateJavascript("(function(){var m=document.querySelector('meta[name=viewport]');if(!m){m=document.createElement('meta');m.name='viewport';document.head.appendChild(m);}m.content='width=1024, initial-scale=1, minimum-scale=0.5, maximum-scale=3, user-scalable=yes';})();", null);
                }
                refreshLayout.setRefreshing(false);
            }
            @Override public void onReceivedError(WebView view, android.webkit.WebResourceRequest request, android.webkit.WebResourceError error) {
                if (request.isForMainFrame()) refreshLayout.setRefreshing(false);
            }
        });
        webView.setWebChromeClient(new WebChromeClient());
        refreshLayout.addView(webView, new ViewGroup.LayoutParams(-1,-1));
        refreshLayout.setOnRefreshListener(() -> webView.reload());
        refreshLayout.setOnChildScrollUpCallback((parent, child) -> webView.getScrollY() > 0);
        root.addView(refreshLayout, new LinearLayout.LayoutParams(-1,0,1));
        setContentView(root);

        creatorTab.setOnClickListener(v -> openSection(CREATOR_URL));
        adsTab.setOnClickListener(v -> openSection(ADS_URL));
        mobile.setOnClickListener(v -> {
            if (desktopMode) {
                desktopMode = false;
                getPreferences(MODE_PRIVATE).edit().putBoolean("desktop_mode", false).apply();
                applyViewMode(true);
            }
        });
        desktop.setOnClickListener(v -> {
            if (!desktopMode) {
                desktopMode = true;
                getPreferences(MODE_PRIVATE).edit().putBoolean("desktop_mode", true).apply();
                applyViewMode(true);
            }
        });

        updateModeLabel();
        if (state == null) openSection(CREATOR_URL);
        else webView.restoreState(state);
    }

    @Override protected void onSaveInstanceState(Bundle outState) {
        if (webView != null) webView.saveState(outState);
        super.onSaveInstanceState(outState);
    }
    @Override public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }
    @Override protected void onDestroy() {
        if (webView != null) { webView.destroy(); webView = null; }
        super.onDestroy();
    }
}