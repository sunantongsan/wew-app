package com.cockro.islandkingdom;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.concurrent.*;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import org.json.*;

/** Optional Google sign-in via system browser + PKCE. Tokens stay native and are excluded from backup. */
final class DuckCloud {
    private static final String BASE="https://uzinxxeadejmzxqmqqtx.supabase.co";
    private static final String KEY="sb_publishable_4R8VSfnmuFq6hAgWRtDX6Q_IcSVh82m";
    private static final String REDIRECT="duckvillage://auth/callback";
    private static final String ALIAS="duck-village-cloud-v1";
    private final Activity activity; private final WebView web; private final Runnable reload;
    private final ExecutorService work=Executors.newSingleThreadExecutor();
    private final File sessionFile, pendingFile;
    private JSONObject session;
    DuckCloud(Activity a,WebView v,Runnable r){activity=a;web=v;reload=r;sessionFile=new File(a.getNoBackupFilesDir(),"dv-cloud.session");pendingFile=new File(a.getNoBackupFilesDir(),"dv-cloud.pkce");}
    private static String b64(byte[] b){return Base64.encodeToString(b,Base64.URL_SAFE|Base64.NO_WRAP|Base64.NO_PADDING);}
    private static String nonce(){byte[] b=new byte[32];new SecureRandom().nextBytes(b);return b64(b);}
    private static byte[] bytes(String s){return s.getBytes(StandardCharsets.UTF_8);}
    private SecretKey key() throws Exception {
        KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
        if(ks.containsAlias(ALIAS))return (SecretKey)ks.getKey(ALIAS,null);
        KeyGenerator kg=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
        kg.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return kg.generateKey();
    }
    private void put(File f,JSONObject obj)throws Exception{
        Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,key());
        byte[] iv=c.getIV(),enc=c.doFinal(bytes(obj.toString()));
        android.util.AtomicFile af=new android.util.AtomicFile(f);FileOutputStream out=af.startWrite();
        try {out.write(iv.length);out.write(iv);out.write(enc);af.finishWrite(out);}
        catch(Exception e){af.failWrite(out);throw e;}
    }
    private JSONObject get(File f)throws Exception{
        byte[] b=new android.util.AtomicFile(f).readFully();int n=b[0]&255;
        if(n!=12||b.length<=n+1)throw new IOException("invalid stored session");
        Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,b,1,n));
        return new JSONObject(new String(c.doFinal(b,n+1,b.length-n-1),StandardCharsets.UTF_8));
    }
    private JSONObject post(String path,JSONObject data,String token)throws Exception{
        HttpURLConnection c=(HttpURLConnection)new URL(BASE+path).openConnection();
        c.setRequestMethod("POST");c.setInstanceFollowRedirects(false);c.setConnectTimeout(12000);c.setReadTimeout(20000);
        c.setDoOutput(true);c.setRequestProperty("Content-Type","application/json");c.setRequestProperty("apikey",KEY);
        if(token!=null)c.setRequestProperty("Authorization","Bearer "+token);
        try {
            try(OutputStream out=c.getOutputStream()){out.write(bytes(data.toString()));}
            int status=c.getResponseCode();if(status<200||status>=300)throw new HttpFailure(status);
            try(InputStream in=c.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
                byte[] b=new byte[8192];int n;while((n=in.read(b))>0){out.write(b,0,n);if(out.size()>1048576)throw new IOException("large response");}
                return new JSONObject(new String(out.toByteArray(),StandardCharsets.UTF_8));
            }
        } finally {c.disconnect();}
    }
    private static final class HttpFailure extends IOException { final int code;HttpFailure(int c){code=c;} }
    private void send(String request,JSONObject result){
        activity.runOnUiThread(()->{if(!activity.isDestroyed())web.evaluateJavascript("typeof onDuckCloud==='function'&&onDuckCloud("+JSONObject.quote(request)+","+JSONObject.quote(result.toString())+")",null);});
    }
    private void fail(String request){try{send(request,new JSONObject().put("error","request_failed"));}catch(Exception ignored){}}
    private JSONObject session()throws Exception{if(session==null)session=get(sessionFile);return session;}
    private void saveSession(JSONObject s)throws Exception{
        if(s.optString("access_token").isEmpty()||s.optString("refresh_token").isEmpty())throw new IOException("invalid auth reply");
        put(sessionFile,s);session=s;
    }
    @JavascriptInterface public boolean available(){return true;}
    @JavascriptInterface public void start(){
        work.execute(()->{try{
            String verifier=nonce();String state=nonce();
            put(pendingFile,new JSONObject().put("verifier",verifier).put("state",state).put("at",System.currentTimeMillis()));
            String redirect=REDIRECT+"?flow="+state;
            Uri url=Uri.parse(BASE+"/auth/v1/authorize").buildUpon().appendQueryParameter("provider","google")
                .appendQueryParameter("redirect_to",redirect).appendQueryParameter("code_challenge",b64(MessageDigest.getInstance("SHA-256").digest(bytes(verifier))))
                .appendQueryParameter("code_challenge_method","s256").appendQueryParameter("prompt","select_account").build();
            activity.runOnUiThread(()->{try{activity.startActivity(new Intent(Intent.ACTION_VIEW,url));}catch(Exception e){fail("auth");}});
        }catch(Exception e){fail("auth");}});
    }
    void callback(Intent intent){
        Uri uri=intent==null?null:intent.getData();
        if(uri==null||!"duckvillage".equals(uri.getScheme())||!"auth".equals(uri.getHost())||!"/callback".equals(uri.getPath()))return;
        // Only a pending locally generated PKCE verifier can redeem this single-use code.
        work.execute(()->{try{
            JSONObject p=get(pendingFile);String code=uri.getQueryParameter("code"),flow=uri.getQueryParameter("flow");
            if(code==null||code.isEmpty()||!p.optString("state").equals(flow)||System.currentTimeMillis()-p.optLong("at")>600000)throw new IOException("stale callback");
            new android.util.AtomicFile(pendingFile).delete();
            saveSession(post("/auth/v1/token?grant_type=pkce",new JSONObject().put("auth_code",code).put("code_verifier",p.getString("verifier")),null));
            send("auth",new JSONObject().put("ok",true));
        }catch(Exception e){fail("auth");}});
    }
    @JavascriptInterface public void invoke(String request,String action,String snapshot,long revision){
        if(request==null||request.length()>64)return;
        if(!("link".equals(action)||"read".equals(action)||"backup".equals(action)||"delete".equals(action)))return;
        if(snapshot!=null&&snapshot.length()>524288){fail(request);return;}
        work.execute(()->{try{
            JSONObject p=new JSONObject().put("p_action",action).put("p_snapshot",snapshot==null||snapshot.isEmpty()?JSONObject.NULL:new JSONObject(snapshot)).put("p_revision",revision);
            JSONObject result;
            try {result=post("/rest/v1/rpc/dv_cloud_backup",p,session().getString("access_token"));}
            catch(HttpFailure e){if(e.code!=401)throw e;saveSession(post("/auth/v1/token?grant_type=refresh_token",new JSONObject().put("refresh_token",session().getString("refresh_token")),null));result=post("/rest/v1/rpc/dv_cloud_backup",p,session().getString("access_token"));}
            send(request,result);
        }catch(Exception e){fail(request);}});
    }
    @JavascriptInterface public void reloadTown(){activity.runOnUiThread(reload);}
    @JavascriptInterface public void signOut(){work.execute(()->{session=null;new android.util.AtomicFile(sessionFile).delete();new android.util.AtomicFile(pendingFile).delete();});}
    void destroy(){work.shutdownNow();}
}
