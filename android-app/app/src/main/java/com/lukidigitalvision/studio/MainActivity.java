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
    private boolean desktopMode;
    private static final String HOME_URL = "https://lukiirwansyah76-bot.github.io/web3-vision/?app=android";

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
        b.setPadding(dp(9), 0, dp(9), 0);
        b.setBackgroundTintList(android.content.res.ColorStateList.valueOf(Color.rgb(47, 72, 77)));
        return b;
    }

    private void updateModeLabel() {
        if (modeLabel != null) modeLabel.setText(desktopMode ? "DESKTOP" : "MOBILE");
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

    private void applyAndroidLayout(WebView view) {
        String css =
            ".site-header{position:sticky!important;top:0!important;z-index:99970!important;background:rgba(12,28,33,.97)!important;backdrop-filter:blur(14px)!important}" +
            "body{padding-bottom:calc(76px + env(safe-area-inset-bottom))!important}" +
            "#web3-app-bottom-nav{position:fixed!important;left:0!important;right:0!important;bottom:0!important;z-index:2147482000!important;display:grid!important;grid-template-columns:repeat(5,minmax(0,1fr))!important;gap:3px!important;padding:7px 8px calc(7px + env(safe-area-inset-bottom))!important;background:rgba(12,27,32,.98)!important;border-top:1px solid #557078!important;box-shadow:0 -8px 24px #0005!important}" +
            "#web3-app-bottom-nav a,#web3-app-bottom-nav button{min-width:0!important;min-height:48px!important;display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:center!important;gap:3px!important;padding:4px 2px!important;border:0!important;border-radius:11px!important;background:transparent!important;color:#a9bec2!important;text-decoration:none!important;font:600 10px/1.15 system-ui,sans-serif!important}" +
            "#web3-app-bottom-nav .nav-icon{font:22px/1 system-ui,sans-serif!important}" +
            "#web3-app-bottom-nav a.active,#web3-app-bottom-nav button.active{background:#263f43!important;color:#f1d18d!important}" +
            "@media(min-width:700px){#web3-app-bottom-nav{left:50%!important;right:auto!important;transform:translateX(-50%)!important;width:min(680px,100%)!important;border:1px solid #557078!important;border-bottom:0!important;border-radius:18px 18px 0 0!important}}";
        String js = "(function(){var id='web3-android-layout',s=document.getElementById(id);if(!s){s=document.createElement('style');s.id=id;document.head.appendChild(s);}s.textContent=" +
            org.json.JSONObject.quote(css) + ";" +
            "var n=document.getElementById('web3-app-bottom-nav');if(!n){n=document.createElement('nav');n.id='web3-app-bottom-nav';n.setAttribute('aria-label','Navigasi aplikasi');" +
            "n.innerHTML=`<a href='index.html#home' data-k='home'><span class='nav-icon'>⌂</span><span>Home</span></a><a href='index.html#explore' data-k='explore'><span class='nav-icon'>◇</span><span>Explore</span></a><a href='index.html#learn' data-k='learn'><span class='nav-icon'>▤</span><span>Learn</span></a><a href='web3-tools.html' data-k='tools'><span class='nav-icon'>⚒</span><span>Tools</span></a><button type='button' data-k='world'><span class='nav-icon'>◎</span><span>World</span></button>`;document.body.appendChild(n);}" +
            "n.querySelectorAll('a').forEach(function(a){a.addEventListener('click',function(){n.querySelectorAll('a,button').forEach(function(x){x.classList.remove('active')});a.classList.add('active')})});" +
            "var w=n.querySelector('[data-k=world]');if(w)w.addEventListener('click',function(){var g=document.getElementById('ldv-world-launcher');if(g)g.click();w.classList.add('active')});" +
            "var k=location.pathname.indexOf('web3-tools.html')>-1?'tools':(location.hash==='#explore'?'explore':(location.hash==='#learn'?'learn':'home'));var a=n.querySelector('[data-k='+k+']');if(a)a.classList.add('active');})();";
        view.evaluateJavascript(js, null);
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
        brand.setText("WEB3 VISION");
        brand.setTextColor(Color.rgb(238,211,157));
        brand.setTextSize(13);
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
            @Override public void onPageFinished(WebView view, String url) {
                applyAndroidLayout(view);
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
        if (state == null) webView.loadUrl(HOME_URL);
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