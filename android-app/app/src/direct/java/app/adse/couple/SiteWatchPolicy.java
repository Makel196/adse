package app.adse.couple;

import java.net.URI;
import java.net.URISyntaxException;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/** Separate policy for the untrusted, user-opened film view. Never used by ADSE's authenticated WebView. */
public final class SiteWatchPolicy {
    public static final int MAX_MESSAGE = 512;
    private SiteWatchPolicy() {}
    public static Set<String> origins() { return new HashSet<>(Arrays.asList(
        "https://hdfilmcehennemi.nl", "https://www.hdfilmcehennemi.nl",
        "https://hdfilmcehennemi.mobi", "https://www.hdfilmcehennemi.mobi")); }
    public static boolean uuid(String value) { return value != null && value.matches("[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}"); }
    public static boolean nonce(String value) { return value != null && value.matches("[a-f0-9]{32}"); }
    private static boolean secure(URI uri) {
        return "https".equals(uri.getScheme()) && uri.getHost() != null && uri.getRawUserInfo() == null && uri.getPort() == -1;
    }
    private static String legacyFilm(String value) {
        if (value == null || value.length() > 512) return null;
        try {
            URI uri = new URI(value);
            if (!secure(uri) || !("hdfilmcehennemi.nl".equals(uri.getHost()) || "www.hdfilmcehennemi.nl".equals(uri.getHost())) ||
                uri.getRawQuery() != null || uri.getRawFragment() != null || uri.getRawPath() == null ||
                !uri.getRawPath().matches("/[a-z0-9]+(?:-[a-z0-9]+)*/?")) return null;
            String path = uri.getRawPath() + (uri.getRawPath().endsWith("/") ? "" : "/");
            return path.length() <= 200 ? "https://www.hdfilmcehennemi.nl" + path : null;
        } catch (URISyntaxException ignored) { return null; }
    }
    private static boolean domain(String host,String suffix) {
        return host.equals(suffix) || host.endsWith("." + suffix);
    }
    private static boolean publicHost(String host) {
        if (host == null || host.length() > 253 || !host.contains(".") || host.endsWith(".") || host.contains(":")) return false;
        String last = host.substring(host.lastIndexOf('.') + 1);
        if (last.matches("[0-9]+|0x[0-9a-f]+")) return false;
        for (String suffix : new String[]{"localhost","local","internal","lan","home.arpa","invalid","makel196.github.io"}) {
            if (domain(host,suffix)) return false;
        }
        return true;
    }
    static boolean playerHost(String host) {
        if (host == null) return false;
        host = host.toLowerCase(Locale.ROOT);
        if (!publicHost(host)) return false;
        for (String suffix : new String[]{"youtube.com","youtube-nocookie.com","youtu.be","googlevideo.com","ytimg.com","challenges.cloudflare.com","recaptcha.net","hcaptcha.com"}) {
            if (domain(host,suffix)) return false;
        }
        return true;
    }
    public static String canonicalFilm(String value) {
        if (value == null || value.length() > 2048) return null;
        try {
            URI uri = new URI(value);
            if (!secure(uri) || uri.getRawFragment() != null || !playerHost(uri.getHost())) return null;
            String host = uri.getHost().toLowerCase(Locale.ROOT);
            if (domain(host,"hdfilmcehennemi.nl") || domain(host,"hdfilmcehennemi.mobi")) return legacyFilm(value);
            if (!host.equals(uri.getRawAuthority())) return null;
            if (uri.getRawPath().isEmpty() && value.length()==2048) return null;
            if (host.matches("(?:.*\\.)?(?:youtube(?:-nocookie)?\\.com|youtu\\.be|hdfilmcehennemi\\.nl)\\..+")) return null;
            return uri.getRawPath().isEmpty() ? "https://" + host + "/" + (uri.getRawQuery()==null ? "" : "?" + uri.getRawQuery()) : value;
        } catch (URISyntaxException ignored) { return null; }
    }
    static boolean embedOrigin(String origin) {
        if (origin == null || origin.length() > 261) return false;
        try {
            URI uri = new URI(origin);
            return secure(uri) && origin.equals("https://" + uri.getHost()) && playerHost(uri.getHost());
        } catch (URISyntaxException ignored) { return false; }
    }
    /** Only the site the user opened and an explicitly chosen embed can receive the video adapter. */
    static final class Target {
        static final String MEDIA_ORIGIN = "https://adse-player.invalid";
        final String url, pageUrl, pageOrigin, embed;
        final boolean legacy, direct;
        Target(String url, String embed) {
            if (url == null || !url.equals(canonicalFilm(url))) throw new IllegalArgumentException("Video address");
            this.url = url;
            URI uri = URI.create(url);
            legacy = legacyFilm(url) != null;
            direct = !legacy && uri.getRawPath().toLowerCase(Locale.ROOT).matches(".*\\.(mp4|m4v|webm|ogv|ogg|m3u8)$");
            if (embed != null && (direct || !embedOrigin(embed))) throw new IllegalArgumentException("Player origin");
            this.embed = embed;
            pageOrigin = direct ? MEDIA_ORIGIN : "https://" + uri.getHost();
            pageUrl = direct ? MEDIA_ORIGIN + "/" : url;
        }
        Set<String> bridgeOrigins() {
            if (legacy && embed == null) return origins();
            Set<String> result = new HashSet<>();
            result.add(pageOrigin);
            if (embed != null) result.add(embed);
            return result;
        }
        boolean accepts(String origin, boolean main) {
            if (legacy && embed == null) return allowedOrigin(origin) && main != playerOrigin(origin);
            return main ? pageOrigin.equals(origin) : embed != null && embed.equals(origin);
        }
        boolean playerInMainFrame() { return !legacy && embed == null; }
        boolean navigation(String address, boolean main) {
            if (address == null || address.length() > 8192) return false;
            if (legacy) {
                if (SiteWatchPolicy.navigation(address, url, main)) return true;
                // Normal third-party players can load without receiving the video bridge.
                // Only a subsequent selection in the native picker grants one exact origin.
                return !main && resource(address) && playerHost(URI.create(address).getHost());
            }
            if (main) {
                int hash = address.indexOf('#');
                return pageUrl.equals(hash < 0 ? address : address.substring(0,hash));
            }
            return !direct && resource(address);
        }
    }
    /** At most two automatic selections of one player, and six in all, for an opened film. */
    static final class AutoEmbeds {
        private final Map<String,Integer> tried = new HashMap<>();
        private int total;
        boolean allow(String origin) {
            int count = tried.getOrDefault(origin,0);
            if (!embedOrigin(origin) || count >= 2 || total >= 6) return false;
            tried.put(origin,count+1); total++;
            return true;
        }
        void stop() { total=6; }
        void reset() { tried.clear(); total=0; }
    }
    public static boolean allowedOrigin(String value) { return origins().contains(value); }
    public static boolean playerOrigin(String value) { return "https://hdfilmcehennemi.mobi".equals(value) || "https://www.hdfilmcehennemi.mobi".equals(value); }
    public static boolean navigation(String value, String initial, boolean mainFrame) {
        if (value == null || value.length() > 8192) return false;
        try {
            URI uri = new URI(value);
            if (!secure(uri)) return false;
            if (mainFrame) {
                String withoutFragment = new URI(uri.getScheme(), uri.getRawAuthority(), uri.getRawPath(), uri.getRawQuery(), null).toString();
                return initial != null && initial.equals(canonicalFilm(withoutFragment));
            }
            // Load the site's ordinary verification widget, without granting it a message bridge.
            return allowedOrigin("https://" + uri.getHost()) || "challenges.cloudflare.com".equals(uri.getHost());
        } catch (URISyntaxException ignored) { return false; }
    }
    public static boolean resource(String value) {
        if (value == null || value.length() > 32768) return false;
        try {
            URI uri = new URI(value);
            return secure(uri) && publicHost(uri.getHost().toLowerCase(Locale.ROOT));
        } catch (URISyntaxException ignored) { return false; }
    }
    public static boolean playback(double position, double rate) {
        return Double.isFinite(position) && position >= 0 && position <= 86400 && Double.isFinite(rate) && rate >= 0.25 && rate <= 2;
    }
    public static boolean media(double duration, double volume) {
        return Double.isFinite(duration) && duration >= 0 && duration <= 86400 && Double.isFinite(volume) && volume >= 0 && volume <= 1;
    }
    public static boolean rateOption(double value) { return value==.75||value==1||value==1.25||value==1.5||value==2; }
    /** Android JSONObject accepts non-JSON syntax and overwrites duplicates; geometry does not. */
    public static boolean layoutJson(String text) {
        if(text==null||text.length()>2048) return false;
        String number="-?(?:0|[1-9][0-9]*)(?:\\.[0-9]+)?(?:[eE][+-]?[0-9]+)?";
        String field="(?:\"(?:session|token)\"\\s*:\\s*\"[a-f0-9-]{1,80}\"|\"(?:x|y|width|height|clipX|clipY|clipWidth|clipHeight|viewportWidth|viewportHeight)\"\\s*:\\s*"+number+"|\"(?:visible|canControl)\"\\s*:\\s*(?:true|false))";
        if(!text.matches("\\s*\\{\\s*"+field+"(?:\\s*,\\s*"+field+")*\\s*\\}\\s*")) return false;
        for(String key:new String[]{"session","token","x","y","width","height","clipX","clipY","clipWidth","clipHeight","viewportWidth","viewportHeight","visible","canControl"}) {
            java.util.regex.Matcher matcher=java.util.regex.Pattern.compile("\\\""+key+"\\\"\\s*:").matcher(text);
            if(!matcher.find()||matcher.find()) return false;
        }
        return true;
    }
    /** Finite CSS geometry supplied only by the authenticated top ADSE document. */
    public static final class Layout {
        public final double x, y, width, height, clipX, clipY, clipWidth, clipHeight, viewportWidth, viewportHeight;
        public final boolean visible, canControl;
        private Layout(double[] v, boolean visible, boolean canControl) {
            x=v[0]; y=v[1]; width=v[2]; height=v[3]; clipX=v[4]; clipY=v[5]; clipWidth=v[6]; clipHeight=v[7]; viewportWidth=v[8]; viewportHeight=v[9];
            this.visible=visible; this.canControl=canControl;
        }
    }
    public static Layout layout(double[] v, boolean visible, boolean canControl) {
        if (v == null || v.length != 10) return null;
        for (int i=0; i<v.length; i++) if (!Double.isFinite(v[i]) || v[i] > 8192 || v[i] < (i < 2 ? -8192 : 0)) return null;
        if (!visible) return new Layout(v, false, canControl);
        if (v[2] < 1 || v[3] < 1 || v[6] < 1 || v[7] < 1 || v[8] < 1 || v[9] < 1) return null;
        final double epsilon = 0.1;
        if (v[4] < Math.max(0,v[0])-epsilon || v[5] < Math.max(0,v[1])-epsilon ||
            v[4]+v[6] > Math.min(v[8],v[0]+v[2])+epsilon || v[5]+v[7] > Math.min(v[9],v[1]+v[3])+epsilon) return null;
        return new Layout(v, true, canControl);
    }
    public static final class Placement {
        public final int left,top,width,height,childLeft,childTop,childWidth,childHeight;
        private Placement(int left,int top,int width,int height,int childLeft,int childTop,int childWidth,int childHeight) {
            this.left=left; this.top=top; this.width=width; this.height=height; this.childLeft=childLeft; this.childTop=childTop; this.childWidth=childWidth; this.childHeight=childHeight;
        }
    }
    public static Placement place(Layout layout,int primaryWidth,int primaryHeight,int offsetX,int offsetY,Placement previous) {
        if(layout==null) return null;
        if(!layout.visible) return previous==null?null:new Placement(previous.left,previous.top,0,0,previous.childLeft,previous.childTop,previous.childWidth,previous.childHeight);
        if(primaryWidth<1||primaryHeight<1) return null;
        double scaleX=primaryWidth/layout.viewportWidth,scaleY=primaryHeight/layout.viewportHeight;
        double clipLeft=Math.max(0,Math.max(layout.x,layout.clipX)),clipTop=Math.max(0,Math.max(layout.y,layout.clipY));
        double clipRight=Math.min(layout.viewportWidth,Math.min(layout.x+layout.width,layout.clipX+layout.clipWidth)),clipBottom=Math.min(layout.viewportHeight,Math.min(layout.y+layout.height,layout.clipY+layout.clipHeight));
        int left=(int)Math.floor(clipLeft*scaleX),top=(int)Math.floor(clipTop*scaleY);
        int right=Math.min(primaryWidth,(int)Math.ceil(clipRight*scaleX)),bottom=Math.min(primaryHeight,(int)Math.ceil(clipBottom*scaleY));
        int fullWidth=(int)Math.round(layout.width*scaleX),fullHeight=(int)Math.round(layout.height*scaleY);
        if(fullWidth<1||fullHeight<1||fullWidth>8192||fullHeight>8192||right<=left||bottom<=top) return null;
        return new Placement(offsetX+left,offsetY+top,right-left,bottom-top,(int)Math.round(layout.x*scaleX)-left,(int)Math.round(layout.y*scaleY)-top,fullWidth,fullHeight);
    }
    public static final class Request {
        public final String action, session, url;
        public final boolean playing, unmute;
        public final double position, rate, value;
        private Request(String action, String session, String url, boolean playing, double position, double rate) {
            this(action, session, url, playing, position, rate, 0);
        }
        private Request(String action, String session, String url, boolean playing, double position, double rate, double value) {
            this(action,session,url,playing,position,rate,value,false);
        }
        private Request(String action, String session, String url, boolean playing, double position, double rate, double value, boolean unmute) {
            this.action = action; this.session = session; this.url = url; this.playing = playing; this.position = position; this.rate = rate; this.value=value; this.unmute=unmute;
        }
    }
    public static Request parse(String value, String currentUrl, boolean mainFrame, String method,
            boolean redirect, boolean foreground, boolean gesture, String expectedNonce) {
        if (!foreground || !mainFrame || !"GET".equals(method) || redirect || !TrustedNavigation.isTrusted(currentUrl) || !nonce(expectedNonce) || value == null || value.length() > 6500) return null;
        try {
            URI uri = new URI(value);
            if (!"adse".equals(uri.getScheme()) || !"site-watch".equals(uri.getRawAuthority()) || uri.getRawFragment() != null ||
                (uri.getRawPath() != null && !uri.getRawPath().isEmpty()) || uri.getRawQuery() == null) return null;
            Map<String, String> fields = new HashMap<>();
            for (String field : uri.getRawQuery().split("&", -1)) {
                String[] pair = field.split("=", -1);
                if (pair.length != 2 || fields.put(pair[0], pair[1]) != null) return null;
            }
            String action = fields.get("action"), session = fields.get("session");
            if (!expectedNonce.equals(fields.get("token")) || !uuid(session)) return null;
            if ("open".equals(action) && gesture && fields.size() == 4) {
                String url = canonicalFilm(URLDecoder.decode(fields.get("url"), StandardCharsets.UTF_8.name()));
                return url == null ? null : new Request(action, session, url, false, 0, 1);
            }
            if (("close".equals(action) || "status".equals(action)) && fields.size() == 3) return new Request(action, session, null, false, 0, 1);
            if ("fullscreen".equals(action) && gesture && fields.size() == 3) return new Request(action, session, null, false, 0, 1);
            if ("cast".equals(action) && gesture && fields.size() == 3) return new Request(action, session, null, false, 0, 1);
            if ("volume".equals(action) && (fields.size() == 4 || fields.size() == 5 && "1".equals(fields.get("unmute")))) {
                String volumeText = fields.get("value");
                if (volumeText == null || !volumeText.matches("(?:0|1)(?:\\.[0-9]{1,6})?")) return null;
                double volume = Double.parseDouble(volumeText);
                return media(0,volume) ? new Request(action, session, null, false, 0, 1, volume, fields.size()==5) : null;
            }
            if (!"apply".equals(action) || fields.size() != 6 || !("0".equals(fields.get("playing")) || "1".equals(fields.get("playing")))) return null;
            String position = fields.get("position"), rate = fields.get("rate");
            if (position == null || rate == null || !position.matches("(?:0|[1-9][0-9]{0,4})(?:\\.[0-9]{1,6})?") || !rate.matches("(?:0|[1-9][0-9]{0,4})(?:\\.[0-9]{1,6})?")) return null;
            double seconds = Double.parseDouble(position), speed = Double.parseDouble(rate);
            return playback(seconds, speed) ? new Request(action, session, null, "1".equals(fields.get("playing")), seconds, speed) : null;
        } catch (Exception ignored) { return null; }
    }
}
