package br.com.axitech.academy;

import android.os.Bundle;
import android.webkit.WebView;
import com.getcapacitor.WebViewListener;
import org.json.JSONObject;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // A página de erro é local e não usa plugins. A URL vem da configuração deste APK.
        bridgeBuilder.addWebViewListener(new WebViewListener() {
            @Override
            public void onPageLoaded(WebView view) {
                if (bridge != null && bridge.getErrorUrl().equals(view.getUrl())) {
                    view.evaluateJavascript("document.getElementById('tentar').href=" +
                        JSONObject.quote(bridge.getServerUrl()), null);
                }
            }
        });
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
