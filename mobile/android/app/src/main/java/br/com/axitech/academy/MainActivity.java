package br.com.axitech.academy;

import android.os.Build;
import android.os.Bundle;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Logger;
import com.getcapacitor.WebViewListener;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;

public class MainActivity extends BridgeActivity {

    private static final String PLAYER = "https://player.mediadelivery.net";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // a tela cheia usa também a faixa da câmera
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams p = getWindow().getAttributes();
            p.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(p);
        }
        // na tela cheia, as barras do sistema voltam ao arrastar da borda e somem sozinhas
        WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView()).setSystemBarsBehavior(
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        );
        prepararPlayer();
    }

    // a WebView leva até meio minuto para gravar os cookies: fechar o app logo depois do login perdia a sessão.
    // Grava ao abrir cada página (o login abre uma) e ao sair da frente
    @Override
    protected void load() {
        bridgeBuilder.addWebViewListener(
            new WebViewListener() {
                @Override
                public void onPageLoaded(WebView view) {
                    CookieManager.getInstance().flush();
                }
            }
        );
        super.load();
    }

    @Override
    public void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }

    // liga o botão de tela cheia do player da Bunny à nossa tela cheia. Só roda dentro do player, nunca em outra página
    private void prepararPlayer() {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return;
        try (InputStream in = getAssets().open("player.js")) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] parte = new byte[4096];
            for (int n; (n = in.read(parte)) > 0; ) out.write(parte, 0, n);
            WebViewCompat.addDocumentStartJavaScript(getBridge().getWebView(), out.toString("UTF-8"), Collections.singleton(PLAYER));
        } catch (IOException | IllegalArgumentException e) {
            Logger.error("player.js", e);
        }
    }
}
