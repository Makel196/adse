package app.adse.couple;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.HashMap;
import java.util.Map;

/** A foreground ADSE-only preference, reassertable by the current trusted document. */
public final class PlayerQuietPolicy {
    private PlayerQuietPolicy() {}
    public static Boolean parse(String value, String currentUrl, boolean mainFrame, String method,
            boolean redirect, boolean foreground, String expectedToken) {
        if(!foreground||!mainFrame||!"GET".equals(method)||redirect||!TrustedNavigation.isTrusted(currentUrl)||
            !SiteWatchPolicy.nonce(expectedToken)||value==null||value.length()>160) return null;
        try {
            URI uri=new URI(value);
            if(!"adse".equals(uri.getScheme())||!"player-quiet".equals(uri.getRawAuthority())||uri.getRawFragment()!=null||
                (uri.getRawPath()!=null&&!uri.getRawPath().isEmpty())||uri.getRawQuery()==null) return null;
            Map<String,String> fields=new HashMap<>();
            for(String field:uri.getRawQuery().split("&",-1)) {
                String[] parts=field.split("=",-1);
                if(parts.length!=2||fields.put(parts[0],parts[1])!=null) return null;
            }
            if(fields.size()!=2||!expectedToken.equals(fields.get("token"))) return null;
            return "1".equals(fields.get("enabled"))?Boolean.TRUE:"0".equals(fields.get("enabled"))?Boolean.FALSE:null;
        } catch(URISyntaxException ignored) { return null; }
    }
}
