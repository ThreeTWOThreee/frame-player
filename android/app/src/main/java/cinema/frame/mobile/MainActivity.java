package cinema.frame.mobile;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.webkit.*;
import android.widget.FrameLayout;
import android.widget.TextView;
import java.io.*;
import java.util.concurrent.atomic.AtomicBoolean;

public final class MainActivity extends Activity {
    private static final String ORIGIN = "http://127.0.0.1:17865";
    private static final AtomicBoolean started = new AtomicBoolean();
    private static native int runServer(String root);
    private WebView web;
    private FrameLayout root;
    private TextView splash;
    private View video;
    private WebChromeClient.CustomViewCallback fullscreen;
    private ValueCallback<Uri[]> picker;
    private PermissionRequest microphone;
    private int retries;

    private void copyAsset(String asset, File target) throws IOException {
        String[] children = getAssets().list(asset);
        if (children != null && children.length > 0) {
            if (!target.isDirectory() && !target.mkdirs()) throw new IOException("Недоступна папка Frame");
            for (String child : children) copyAsset(asset + "/" + child, new File(target, child));
            return;
        }
        try (InputStream input = getAssets().open(asset); FileOutputStream output = new FileOutputStream(target)) {
            byte[] data = new byte[65536];
            int len;
            while ((len = input.read(data)) != -1) output.write(data, 0, len);
        }
    }

    private void launch() {
        if (!started.compareAndSet(false,true)) {
            web.loadUrl(ORIGIN);
            return;
        }
        new Thread(() -> {
            try {
                System.loadLibrary("node");
                System.loadLibrary("frame");
                File folder = getFilesDir();
                long stamp = getPackageManager().getPackageInfo(getPackageName(),0).lastUpdateTime;
                File marker = new File(folder,"installed-" + stamp);
                if (!marker.exists()) {
                    copyAsset("runtime", new File(folder, "runtime"));
                    marker.createNewFile();
                }
                runOnUiThread(() -> web.postDelayed(() -> web.loadUrl(ORIGIN),500));
                int result = runServer(folder.getAbsolutePath());
                runOnUiThread(() -> splash.setText("Сервер Frame остановлен (" + result + ")"));
            } catch (Exception | LinkageError error) {
                android.util.Log.e("Frame","Launch",error);
                runOnUiThread(() -> splash.setText("Не удалось запустить Frame. Перезапустите приложение."));
            }
        },"FrameServer").start();
    }

    @Override public void onCreate(Bundle bundle) {
        super.onCreate(bundle);
        root = new FrameLayout(this);
        web = new WebView(this);
        splash = new TextView(this);
        splash.setText("Frame");
        splash.setTextSize(32);
        splash.setGravity(Gravity.CENTER);
        splash.setTextColor(Color.WHITE);
        splash.setBackgroundColor(Color.rgb(11,11,13));
        web.setBackgroundColor(Color.rgb(11,11,13));
        root.addView(web);
        root.addView(splash);
        setContentView(root);
        root.setOnApplyWindowInsetsListener((v,insets) -> {
            if (video == null) v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets;
        });
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest req) {
                return req.isForMainFrame() && !req.getUrl().toString().startsWith(ORIGIN+"/");
            }
            @Override public void onReceivedError(WebView w, WebResourceRequest req, WebResourceError error) {
                if(!req.isForMainFrame()) return;
                if(retries++ < 15) w.postDelayed(() -> w.loadUrl(ORIGIN),500);
                else splash.setText("Frame не отвечает. Нажмите для повтора.");
            }
            @Override public void onPageFinished(WebView w, String url) {
                if (url.startsWith(ORIGIN)) w.evaluateJavascript("document.getElementById('root')!==null", result -> {
                    if ("true".equals(result)) {
                        splash.setVisibility(View.GONE);
                        retries=0;
                    }
                });
            }
        });
        splash.setOnClickListener(v -> { if(retries>15){retries=0;web.loadUrl(ORIGIN);} });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public void onShowCustomView(View view, CustomViewCallback callback) {
                if(video!=null){callback.onCustomViewHidden();return;}
                video=view;
                fullscreen=callback;
                root.setPadding(0,0,0,0);
                root.addView(video,new FrameLayout.LayoutParams(-1,-1));
                video.setSystemUiVisibility(5894);
            }
            @Override public void onHideCustomView(){leaveFullscreen();}
            @Override public void onPermissionRequest(PermissionRequest request) {
                if(!ORIGIN.equals(request.getOrigin().toString().replaceAll("/$","")) ||
                    !java.util.Arrays.asList(request.getResources()).contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)){
                    request.deny();
                    return;
                }
                if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED)
                    request.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
                else {
                    microphone=request;
                    requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},9);
                }
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest request){
                if(microphone==request) microphone=null;
            }
            @Override public boolean onShowFileChooser(WebView w, ValueCallback<Uri[]> callback, FileChooserParams params){
                if(picker!=null)picker.onReceiveValue(null);
                picker=callback;
                try {startActivityForResult(params.createIntent(),7);}
                catch(android.content.ActivityNotFoundException e){picker.onReceiveValue(null);picker=null;}
                return true;
            }
        });
        launch();
    }
    private void leaveFullscreen() {
        if(video==null)return;
        root.removeView(video);
        video=null;
        root.setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
        root.requestApplyInsets();
        fullscreen.onCustomViewHidden();
    }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] results){
        super.onRequestPermissionsResult(code,permissions,results);
        if(code==9 && microphone!=null){
            if(results.length>0&&results[0]==PackageManager.PERMISSION_GRANTED)
                microphone.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            else microphone.deny();
            microphone=null;
        }
    }
    @Override protected void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        if(code==7&&picker!=null){
            picker.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result,data));
            picker=null;
        }
    }
    @Override public void onBackPressed(){
        if(video!=null){leaveFullscreen();return;}
        web.evaluateJavascript("(()=>{const d=document.querySelector('dialog[open]');if(d){d.dispatchEvent(new Event('cancel'));return true}if(document.querySelector('.cinemaRoot')){dispatchEvent(new Event('frame:back'));return true}if(document.querySelector('.subpage')){document.querySelector('nav button').click();return true}return false})()", r->{
            if(!"true".equals(r))moveTaskToBack(true);
        });
    }
    @Override protected void onPause(){
        web.evaluateJavascript("dispatchEvent(new Event('frame:persist'))",null);
        super.onPause();
    }
    @Override protected void onDestroy(){
        web.destroy();
        super.onDestroy();
    }
}
