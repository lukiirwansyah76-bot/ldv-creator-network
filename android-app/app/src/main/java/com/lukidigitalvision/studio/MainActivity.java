package com.lukidigitalvision.studio;

import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.FrameLayout;

public class MainActivity extends Activity {
    private static final String CREATOR_URL = "https://lukiirwansyah76-bot.github.io/ldv-creator-network/";
    private static final String ADS_URL = "https://lukiirwansyah76-bot.github.io/ldv-ads/";
    private WebView creatorView, adsView;
    private FrameLayout content;
    private Button creatorTab, adsTab;
    private int activeTab = 0;
    private final int ink = Color.rgb(20, 24, 27);
    private final int gold = Color.rgb(216, 181, 109);

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(ink);
        getWindow().setNavigationBarColor(ink);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.rgb(13, 14, 16));

        TextView brand = new TextView(this);
        brand.setText("LUKI DIGITAL VISION  /  STUDIO");
        brand.setTextColor(gold);
        brand.setTextSize(14);
        brand.setLetterSpacing(.12f);
        brand.setGravity(Gravity.CENTER_VERTICAL);
        brand.setPadding(20, 18, 20, 18);
        brand.setBackgroundColor(ink);
        root.addView(brand, new LinearLayout.LayoutParams(-1, 58));

        LinearLayout tabs = new LinearLayout(this);
        tabs.setOrientation(LinearLayout.HORIZONTAL);
        tabs.setPadding(12, 10, 12, 10);
        tabs.setBackgroundColor(ink);
        creatorTab = makeTab("CREATOR NETWORK");
        adsTab = makeTab("ADS STUDIO");
        tabs.addView(creatorTab, new LinearLayout.LayoutParams(0, 48, 1));
        tabs.addView(adsTab, new LinearLayout.LayoutParams(0, 48, 1));
        root.addView(tabs);

        content = new FrameLayout(this);
        root.addView(content, new LinearLayout.LayoutParams(-1, 0, 1));

        creatorView = makeWebView();
        adsView = makeWebView();
        content.addView(creatorView);
        content.addView(adsView);
        adsView.setVisibility(View.GONE);

        creatorTab.setOnClickListener(v -> selectTab(0));
        adsTab.setOnClickListener(v -> selectTab(1));
        setContentView(root);

        creatorView.loadUrl(CREATOR_URL);
        adsView.loadUrl(ADS_URL);
        selectTab(0);
    }

    private Button makeTab(String label) {
        Button b = new Button(this);
        b.setText(label);
        b.setTextSize(12);
        b.setAllCaps(false);
        b.setTextColor(Color.WHITE);
        b.setBackgroundTintList(android.content.res.ColorStateList.valueOf(Color.rgb(48, 49, 50)));
        return b;
    }

    private WebView makeWebView() {
        WebView w = new WebView(this);
        w.setBackgroundColor(Color.rgb(13, 14, 16));
        w.getSettings().setJavaScriptEnabled(true);
        w.getSettings().setDomStorageEnabled(true);
        w.getSettings().setAllowFileAccess(false);
        w.getSettings().setAllowContentAccess(false);
        w.getSettings().setSupportMultipleWindows(false);
        w.setWebChromeClient(new WebChromeClient());
        w.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String host = request.getUrl().getHost();
                if (host != null && (host.equals("lukiirwansyah76-bot.github.io") ||
                        host.endsWith(".github.io"))) return false;
                return false;
            }
        });
        return w;
    }

    private void selectTab(int tab) {
        activeTab = tab;
        creatorView.setVisibility(tab == 0 ? View.VISIBLE : View.GONE);
        adsView.setVisibility(tab == 1 ? View.VISIBLE : View.GONE);
        creatorTab.setBackgroundTintList(android.content.res.ColorStateList.valueOf(tab == 0 ? gold : Color.rgb(48,49,50)));
        adsTab.setBackgroundTintList(android.content.res.ColorStateList.valueOf(tab == 1 ? gold : Color.rgb(48,49,50)));
        creatorTab.setTextColor(tab == 0 ? ink : Color.WHITE);
        adsTab.setTextColor(tab == 1 ? ink : Color.WHITE);
    }

    @Override public void onBackPressed() {
        WebView current = activeTab == 0 ? creatorView : adsView;
        if (current != null && current.canGoBack()) current.goBack();
        else if (activeTab == 1) selectTab(0);
        else super.onBackPressed();
    }

    @Override protected void onDestroy() {
        if (creatorView != null) creatorView.destroy();
        if (adsView != null) adsView.destroy();
        super.onDestroy();
    }
}
