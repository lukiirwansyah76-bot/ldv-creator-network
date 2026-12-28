package com.lukidigitalvision.studio;

import android.app.Activity;
import android.app.AlertDialog;
import android.os.Bundle;
import android.graphics.Color;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.RadialGradient;
import android.graphics.Shader;
import android.graphics.drawable.ColorDrawable;
import android.animation.ValueAnimator;
import android.view.View;
import android.view.animation.LinearInterpolator;
import android.view.Gravity;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import android.widget.GridView;
import android.widget.ArrayAdapter;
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
    private static final String LDV_URL = "https://lukiirwansyah76-bot.github.io/";
    private static final String WEB3_URL = "https://lukiirwansyah76-bot.github.io/web3-vision/";
    private static final String GLOBAL_PICKS_URL = "https://lukiirwansyah76-bot.github.io/global-tech-picks.html";

    private int dp(float value) {
        return (int)(value * getResources().getDisplayMetrics().density + 0.5f);
    }

    private Button makeButton(String label) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(10);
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

    // Canvas-rendered spherical globe with rotating landmasses, graticule and atmosphere.
    private class LDVGlobeView extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final ValueAnimator spin;
        private float angle = 0f;

        LDVGlobeView() {
            super(MainActivity.this);
            spin = ValueAnimator.ofFloat(0f, 360f);
            spin.setDuration(18000L);
            spin.setRepeatCount(ValueAnimator.INFINITE);
            spin.setInterpolator(new LinearInterpolator());
            spin.addUpdateListener(a -> { angle = (float)a.getAnimatedValue(); invalidate(); });
            spin.start();
        }

        private void paintCircle(Canvas c, float x, float y, float r, int color, Paint.Style style, float width) {
            p.setShader(null); p.setColor(color); p.setStyle(style); p.setStrokeWidth(width);
            c.drawCircle(x, y, r, p);
        }

        private void continent(Canvas c, float cx, float cy, float r, float[][] pts, float turn) {
            Path path = new Path();
            for (int i=0;i<pts.length;i++) {
                float lon=(float)Math.toRadians(pts[i][0]+turn);
                float lat=pts[i][1];
                float x=cx+(float)Math.sin(lon)*r*0.91f;
                float y=cy-lat*r*0.88f;
                if(i==0) path.moveTo(x,y); else path.lineTo(x,y);
            }
            path.close();
            p.setShader(null); p.setColor(Color.rgb(93,170,139)); p.setStyle(Paint.Style.FILL);
            c.drawPath(path,p);
            p.setColor(Color.argb(70,205,238,190)); p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(0.8f);
            c.drawPath(path,p);
        }

        @Override protected void onDraw(Canvas canvas) {
            super.onDraw(canvas);
            float w=getWidth(), h=getHeight(), cx=w/2f, cy=h/2f;
            float r=Math.min(w,h)*0.405f;
            p.setStyle(Paint.Style.FILL);
            p.setShader(new RadialGradient(cx-r*.25f,cy-r*.34f,r*1.55f,
                new int[]{Color.rgb(45,115,153),Color.rgb(12,48,79),Color.rgb(4,17,34)},
                new float[]{0f,.68f,1f},Shader.TileMode.CLAMP));
            canvas.drawCircle(cx,cy,r+dp(3),p);
            p.setShader(null);
            p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(dp(1.6f));
            p.setColor(Color.argb(210,225,190,112)); canvas.drawCircle(cx,cy,r+dp(2),p);

            int save=canvas.save();
            Path clip=new Path(); clip.addCircle(cx,cy,r,Path.Direction.CW); canvas.clipPath(clip);
            p.setStyle(Paint.Style.FILL);
            p.setShader(new RadialGradient(cx-r*.35f,cy-r*.42f,r*1.65f,
                new int[]{Color.rgb(34,121,158),Color.rgb(9,54,88),Color.rgb(2,20,42)},
                new float[]{0f,.62f,1f},Shader.TileMode.CLAMP));
            canvas.drawCircle(cx,cy,r,p); p.setShader(null);

            float turn=angle;
            continent(canvas,cx,cy,r,new float[][]{{-17,35},{-5,52},{13,50},{27,40},{35,20},{28,4},{17,-7},{12,-30},{1,-35},{-8,-12},{-18,3},{-25,22}},turn);
            continent(canvas,cx,cy,r,new float[][]{{-82,12},{-70,28},{-55,22},{-48,7},{-58,-8},{-67,-30},{-76,-48},{-84,-22}},turn);
            continent(canvas,cx,cy,r,new float[][]{{43,34},{58,48},{78,42},{91,24},{82,8},{67,1},{57,-13},{47,2}},turn);
            continent(canvas,cx,cy,r,new float[][]{{112,28},{130,42},{151,35},{160,18},{148,3},{132,-5},{119,9}},turn);
            continent(canvas,cx,cy,r,new float[][]{{-8,-42},{8,-47},{23,-55},{30,-70},{14,-78},{-2,-65}},turn);

            p.setShader(null); p.setColor(Color.argb(75,145,220,235)); p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(dp(.7f));
            for(int i=1;i<=3;i++) {
                float ry=r*i/4f;
                canvas.drawOval(new RectF(cx-r,cy-ry,cx+r,cy+ry),p);
            }
            for(int i=0;i<5;i++) {
                float width=(float)Math.abs(Math.cos(Math.toRadians((i*36f)+turn)))*r*2f;
                canvas.drawOval(new RectF(cx-width/2f,cy-r,cx+width/2f,cy+r),p);
            }
            // Subtle ocean sheen and polar illumination.
            p.setStyle(Paint.Style.FILL);
            p.setShader(new RadialGradient(cx-r*.48f,cy-r*.55f,r*.95f,
                new int[]{Color.argb(105,210,246,255),Color.argb(0,210,246,255)},
                null,Shader.TileMode.CLAMP));
            canvas.drawCircle(cx,cy,r,p); p.setShader(null);
            canvas.restoreToCount(save);

            p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(dp(2.2f));
            p.setColor(Color.argb(190,105,218,225)); canvas.drawCircle(cx,cy,r+dp(1),p);
            p.setStyle(Paint.Style.FILL);
            p.setShader(new RadialGradient(cx-r*.35f,cy-r*.45f,r*.48f,
                new int[]{Color.argb(100,255,255,255),Color.argb(0,255,255,255)},
                null,Shader.TileMode.CLAMP));
            canvas.drawCircle(cx,cy,r,p); p.setShader(null);
        }

        @Override protected void onDetachedFromWindow() {
            spin.cancel();
            super.onDetachedFromWindow();
        }
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(Color.rgb(24,39,43));
        getWindow().setNavigationBarColor(Color.rgb(24,39,43));
        desktopMode = getPreferences(MODE_PRIVATE).getBoolean("desktop_mode", false);

        FrameLayout screen = new FrameLayout(this);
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
        screen.addView(root, new FrameLayout.LayoutParams(-1, -1));

        // LDV WORLD: animated canvas globe, persistent above both Studio tabs.
        LDVGlobeView worldButton = new LDVGlobeView();
        worldButton.setContentDescription("LDV World ecosystem navigation");
        FrameLayout.LayoutParams worldParams = new FrameLayout.LayoutParams(dp(68), dp(68), Gravity.BOTTOM | Gravity.END);
        worldParams.setMargins(0, 0, dp(14), dp(18));
        screen.addView(worldButton, worldParams);
        worldButton.setOnClickListener(v -> {
            final String[] destinations = {
                "LDV HOME",
                "GLOBAL PICKS",
                "WEB3 VISION",
                "CREATOR NETWORK",
                "ADS STUDIO",
                "PARALLEL WORLD\\nCOMING SOON"
            };
            GridView menuGrid = new GridView(this);
            menuGrid.setNumColumns(3);
            menuGrid.setHorizontalSpacing(dp(8));
            menuGrid.setVerticalSpacing(dp(8));
            menuGrid.setStretchMode(GridView.STRETCH_COLUMN_WIDTH);
            menuGrid.setPadding(dp(12), dp(8), dp(12), dp(8));
            menuGrid.setAdapter(new ArrayAdapter<String>(this, android.R.layout.simple_list_item_1, destinations) {
                @Override public View getView(int position, View convertView, ViewGroup parent) {
                    TextView item = (TextView) super.getView(position, convertView, parent);
                    item.setGravity(Gravity.CENTER);
                    item.setTextSize(12);
                    item.setTextColor(Color.rgb(238,211,157));
                    item.setPadding(dp(5), dp(12), dp(5), dp(12));
                    item.setMinHeight(dp(76));
                    item.setBackgroundColor(Color.rgb(24,39,43));
                    return item;
                }
            });
            AlertDialog menuDialog = new AlertDialog.Builder(this)
                .setTitle("LDV WORLD")
                .setView(menuGrid)
                .setNegativeButton("Tutup", null)
                .create();
            menuGrid.setOnItemClickListener((parent, itemView, which, id) -> {
                menuDialog.dismiss();
                if (which == 5) {
                    Toast.makeText(this, "LDV PARALLEL WORLD segera hadir.", Toast.LENGTH_SHORT).show();
                    return;
                }
                String[] urls = {LDV_URL, GLOBAL_PICKS_URL, WEB3_URL, CREATOR_URL, ADS_URL};
                // Destination LDV apps provide their own globe; hide Studio's launcher to avoid duplicates.
                worldButton.setVisibility(View.GONE);
                openSection(urls[which]);
            });
            menuDialog.show();
            if (menuDialog.getWindow() != null) {
                menuDialog.getWindow().setBackgroundDrawable(new ColorDrawable(Color.rgb(24,39,43)));
            }
        });
        setContentView(screen);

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