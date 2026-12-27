package app.adse.couple;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

public final class SiteWatchChecks {
    private static int checks;
    private static final String NONCE = "a".repeat(32), SESSION = "12345678-1234-4234-8234-123456789abc";
    private static final String FILM = "https://www.hdfilmcehennemi.nl/the-thing/";
    private static void check(boolean value) { checks++; if (!value) throw new AssertionError("SiteWatch policy check " + checks + " failed"); }
    private static String base(String action) { return "adse://site-watch?action=" + action + "&session=" + SESSION + "&token=" + NONCE; }
    private static SiteWatchPolicy.Request parse(String value) { return SiteWatchPolicy.parse(value, TrustedNavigation.HOME, true, "GET", false, true, true, NONCE); }
    public static void main(String[] args) {
        check(FILM.equals(SiteWatchPolicy.canonicalFilm(FILM)));
        check(FILM.equals(SiteWatchPolicy.canonicalFilm("https://hdfilmcehennemi.nl/the-thing")));
        for (String invalid : new String[] { "http://www.hdfilmcehennemi.nl/the-thing/", FILM + "?", FILM + "#", FILM.replace(".nl/", ".nl:443/"),
            FILM.replace("https://", "https://user@"), FILM.replace("www.", "evil."), FILM.replace(".nl/", ".mobi/"), FILM + "other/", FILM.replace("the-thing", "%74he-thing"), null }) check(SiteWatchPolicy.canonicalFilm(invalid) == null);
        String open = base("open") + "&url=" + URLEncoder.encode(FILM, StandardCharsets.UTF_8);
        check(parse(open) != null && FILM.equals(parse(open).url));
        check(parse(base("status")) != null); check(parse(base("close")) != null);
        String apply = base("apply") + "&playing=1&position=90.125&rate=1.25";
        check(parse(apply) != null && parse(apply).position == 90.125);
        for (String invalid : new String[] { open + "&extra=1", open + "&action=close", open + "&token=" + NONCE, open + "&", open + "#", open.replace("site-watch?", "site-watch/?"),
            open.replace("adse://", "https://"), open.replace(SESSION, "invalid"), open.replace(NONCE, "b".repeat(32)), apply + "&volume=1", apply.replace("rate=1.25", "rate=4"),
            apply.replace("position=90.125", "position=NaN"), apply.replace("position=90.125", "position=-1"), apply.replace("playing=1", "playing=true"), base("unknown") }) check(parse(invalid) == null);
        check(SiteWatchPolicy.parse(open, TrustedNavigation.HOME, true, "GET", false, true, false, NONCE) == null);
        check(SiteWatchPolicy.parse(apply, TrustedNavigation.HOME, true, "GET", false, true, false, NONCE) != null);
        check(SiteWatchPolicy.parse(open, TrustedNavigation.HOME, false, "GET", false, true, true, NONCE) == null);
        check(SiteWatchPolicy.parse(open, TrustedNavigation.HOME, true, "POST", false, true, true, NONCE) == null);
        check(SiteWatchPolicy.parse(open, TrustedNavigation.HOME, true, "GET", true, true, true, NONCE) == null);
        check(SiteWatchPolicy.parse(open, TrustedNavigation.HOME, true, "GET", false, false, true, NONCE) == null);
        check(SiteWatchPolicy.parse(open, "https://evil.example/", true, "GET", false, true, true, NONCE) == null);
        check(SiteWatchPolicy.navigation(FILM, FILM, true)); check(SiteWatchPolicy.navigation(FILM + "#player", FILM, true));
        check(!SiteWatchPolicy.navigation(FILM.replace("the-thing", "other"), FILM, true));
        check(SiteWatchPolicy.navigation("https://www.hdfilmcehennemi.mobi/video/embed/abc", FILM, false));
        String challenge = "https://challenges.cloudflare.com/cdn-cgi/challenge-platform/widget/turnstile?mode=normal";
        check(SiteWatchPolicy.navigation(challenge, FILM, false));
        check(!SiteWatchPolicy.navigation(challenge, FILM, true));
        check(!SiteWatchPolicy.allowedOrigin("https://challenges.cloudflare.com"));
        check(!SiteWatchPolicy.playerOrigin("https://challenges.cloudflare.com"));
        check(!SiteWatchPolicy.origins().contains("https://challenges.cloudflare.com"));
        for (String invalid : new String[] { challenge.replace("https:", "http:"), challenge.replace(".com/", ".com:443/"),
            challenge.replace("https://", "https://user@"), challenge.replace("challenges.cloudflare.com", "challenges.cloudflare.com.evil.example"),
            challenge.replace("challenges.cloudflare.com", "evil.challenges.cloudflare.com"), challenge.replace("challenges.cloudflare.com", "cloudflare.com") })
            check(!SiteWatchPolicy.navigation(invalid, FILM, false));
        for (String invalid : new String[] { "https://makel196.github.io/adse/", "https://makel196.github.io/other/", "file:///test", "content://test", "intent://test", "adse://notifications", "javascript:alert(1)", "http://www.hdfilmcehennemi.mobi/video" }) {
            check(!SiteWatchPolicy.navigation(invalid, FILM, false)); check(!SiteWatchPolicy.resource(invalid));
        }
        check(!SiteWatchPolicy.navigation("https://unknown-player.example/embed", FILM, false));
        check(SiteWatchPolicy.resource("https://cdn.example/video-resource"));
        check(SiteWatchPolicy.origins().size() == 4 && !SiteWatchPolicy.origins().contains("*"));
        check(SiteWatchPolicy.playerOrigin("https://www.hdfilmcehennemi.mobi")); check(!SiteWatchPolicy.playerOrigin("https://www.hdfilmcehennemi.nl"));
        String site = "https://cinema.example/watch?id=123&mode=play";
        String embed = "https://player.vimeo.com";
        SiteWatchPolicy.Target generic = new SiteWatchPolicy.Target(site,null);
        check(site.equals(parse(base("open")+"&url="+URLEncoder.encode(site,StandardCharsets.UTF_8)).url));
        check(generic.playerInMainFrame() && !generic.legacy && !generic.direct);
        check(generic.navigation(site,true) && generic.navigation(site+"#player",true));
        check(!generic.navigation(site+"&other=1",true) && !generic.navigation(embed,true));
        check(generic.navigation(embed+"/video/123",false) && !generic.accepts(embed,false));
        check(generic.accepts("https://cinema.example",true) && !generic.accepts("https://cinema.example",false));
        check(generic.bridgeOrigins().size()==1 && generic.bridgeOrigins().contains("https://cinema.example"));
        SiteWatchPolicy.Target selected = new SiteWatchPolicy.Target(site,embed);
        check(selected.accepts(embed,false) && !selected.accepts(embed,true) && !selected.playerInMainFrame());
        check(selected.bridgeOrigins().size()==2 && !selected.bridgeOrigins().contains("*"));
        check(!selected.accepts("https://ads.example",false) && !selected.accepts("https://cinema.example",false));
        check(!SiteWatchPolicy.embedOrigin(embed+"/video/123") && !SiteWatchPolicy.embedOrigin(embed+"?id=123"));
        for(String host:new String[]{"localhost","private.local","api.internal","media.lan","192.168.1.1","[::1]","0x7f.0.0.1",
                "www.youtube.com","music.youtube.com","www.youtube-nocookie.com","youtu.be","cache.googlevideo.com","ytimg.com","makel196.github.io",
                "challenges.cloudflare.com","hcaptcha.com","adse-player.invalid","private.example:8443","staff@public.example","shortname"}) {
            check(SiteWatchPolicy.canonicalFilm("https://"+host+"/clip.mp4")==null);
            check(!SiteWatchPolicy.embedOrigin("https://"+host));
        }
        for(String ext:new String[]{"MP4","m4v","webm","ogv","ogg","m3u8"}) {
            String media="https://cdn.example/clip."+ext+"?v=1";
            SiteWatchPolicy.Target direct=new SiteWatchPolicy.Target(media,null);
            check(direct.direct && direct.playerInMainFrame() && direct.navigation(direct.pageUrl,true));
            check(!direct.navigation(media,true) && !direct.navigation(site,false));
            check(direct.accepts(direct.pageOrigin,true) && !direct.accepts(direct.pageOrigin,false) && !direct.accepts("https://cdn.example",true));
        }
        check(!new SiteWatchPolicy.Target("https://cinema.example/watch?video=clip.mp4",null).direct);
        check(SiteWatchPolicy.canonicalFilm(site+"#part")==null);
        check(SiteWatchPolicy.canonicalFilm(site+"x".repeat(2048))==null);
        check("https://cinema.example/".equals(SiteWatchPolicy.canonicalFilm("https://cinema.example")));
        SiteWatchPolicy.Target old = new SiteWatchPolicy.Target(FILM,null);
        check(old.navigation(embed+"/video/123",false) && !old.navigation(embed+"/video/123",true));
        check(!old.accepts(embed,false) && !old.bridgeOrigins().contains(embed));
        SiteWatchPolicy.Target alternative = new SiteWatchPolicy.Target(FILM,embed);
        check(alternative.accepts(embed,false) && !alternative.accepts(embed,true));
        check(alternative.accepts("https://www.hdfilmcehennemi.nl",true) && !alternative.playerInMainFrame());
        check(!alternative.accepts("https://www.hdfilmcehennemi.mobi",false));
        check(alternative.bridgeOrigins().size()==2 && alternative.bridgeOrigins().contains(embed));
        for(String address : new String[]{"http://player.example/abc","https://localhost/test","https://makel196.github.io/adse/","https://www.youtube.com/embed/abc","https://192.168.0.2/abc"})
            check(!old.navigation(address,false));
        check(old.legacy && !old.playerInMainFrame() && old.accepts("https://www.hdfilmcehennemi.mobi",false));
        check(!old.accepts("https://www.hdfilmcehennemi.mobi",true) && !old.accepts("https://www.hdfilmcehennemi.nl",false));
        check(SiteWatchPolicy.playback(86400, 2)); check(!SiteWatchPolicy.playback(Double.NaN, 1)); check(!SiteWatchPolicy.playback(0, Double.POSITIVE_INFINITY));
        String volume=base("volume")+"&value=0.375";
        check(parse(volume)!=null&&parse(volume).value==.375&&!parse(volume).unmute);
        check(parse(volume+"&unmute=1")!=null&&parse(volume+"&unmute=1").unmute);
        check(parse(base("fullscreen"))!=null);
        check(SiteWatchPolicy.parse(base("fullscreen"),TrustedNavigation.HOME,true,"GET",false,true,false,NONCE)==null);
        for(String invalid:new String[]{volume.replace("0.375","1.1"),volume.replace("0.375","NaN"),volume+"&extra=1",volume+"&unmute=0",volume+"&unmute=true",volume+"&unmute=1&extra=1",base("fullscreen")+"&value=1"}) check(parse(invalid)==null);
        check(SiteWatchPolicy.media(7200,1)); check(SiteWatchPolicy.media(0,0)); check(!SiteWatchPolicy.media(Double.NaN,.5)); check(!SiteWatchPolicy.media(86401,.5)); check(!SiteWatchPolicy.media(120,Double.POSITIVE_INFINITY));
        double[] slot={20,100,320,180,20,100,320,180,390,800};
        SiteWatchPolicy.Layout normal=SiteWatchPolicy.layout(slot,true,true); check(normal!=null&&normal.canControl&&normal.visible);
        SiteWatchPolicy.Placement normalPixels=SiteWatchPolicy.place(normal,780,1600,7,12,null);
        check(normalPixels.left==47&&normalPixels.top==212&&normalPixels.width==640&&normalPixels.height==360);
        check(normalPixels.childLeft==0&&normalPixels.childTop==0&&normalPixels.childWidth==640&&normalPixels.childHeight==360);
        SiteWatchPolicy.Layout partial=SiteWatchPolicy.layout(new double[]{-20,-40,320,180,0,0,300,140,390,800},true,false);
        check(partial!=null&&!partial.canControl);
        SiteWatchPolicy.Placement clipped=SiteWatchPolicy.place(partial,780,1600,7,12,normalPixels);
        check(clipped.left==7&&clipped.top==12&&clipped.width==600&&clipped.height==280);
        check(clipped.childLeft==-40&&clipped.childTop==-80&&clipped.childWidth==640&&clipped.childHeight==360);
        SiteWatchPolicy.Layout hidden=SiteWatchPolicy.layout(new double[]{0,0,0,0,0,0,0,0,390,800},false,false);
        SiteWatchPolicy.Placement hiddenPixels=SiteWatchPolicy.place(hidden,780,1600,7,12,clipped);
        check(hiddenPixels.width==0&&hiddenPixels.height==0&&hiddenPixels.childWidth==640&&hiddenPixels.childHeight==360);
        check(hiddenPixels.childLeft==-40&&hiddenPixels.childTop==-80);
        check(SiteWatchPolicy.place(hidden,780,1600,7,12,null)==null);
        SiteWatchPolicy.Placement restored=SiteWatchPolicy.place(normal,780,1600,7,12,hiddenPixels);
        check(restored.left==normalPixels.left&&restored.top==normalPixels.top&&restored.width==normalPixels.width&&restored.height==normalPixels.height);
        check(SiteWatchPolicy.place(normal,0,1600,0,0,null)==null);
        for(int i=0;i<10;i++) { double[] invalid=slot.clone(); invalid[i]=Double.NaN; check(SiteWatchPolicy.layout(invalid,true,true)==null); }
        for(double[] invalid:new double[][]{{0,0,320,180,0,0,321,180,390,800},{0,0,320,180,0,0,320,181,390,800},{0,0,320,180,0,0,320,180,319,800},{-8193,0,320,180,0,0,20,180,390,800},{0,0,0,180,0,0,0,180,390,800},{0,0,320,180,0,0,320,180,0,800}}) check(SiteWatchPolicy.layout(invalid,true,true)==null);
        check(SiteWatchPolicy.layout(new double[]{20.01,100,320,180,20,100,320.02,180,390,800},true,true)!=null);
        String json="{\"session\":\""+SESSION+"\",\"token\":\""+NONCE+"\",\"x\":-20,\"y\":-40,\"width\":320,\"height\":180,\"clipX\":0,\"clipY\":0,\"clipWidth\":300,\"clipHeight\":140,\"viewportWidth\":390,\"viewportHeight\":800,\"visible\":true,\"canControl\":false}";
        check(SiteWatchPolicy.layoutJson(json));
        SiteWatchPolicy.AutoEmbeds auto=new SiteWatchPolicy.AutoEmbeds();
        check(auto.allow("https://player.example.com") && auto.allow("https://player.example.com") && !auto.allow("https://player.example.com"));
        check(auto.allow("https://other.example.com") && !auto.allow("https://www.youtube.com") && !auto.allow("http://plain.example.com"));
        auto.stop(); check(!auto.allow("https://third.example.com"));
        auto.reset(); check(auto.allow("https://player.example.com"));
        check(SiteWatchPolicy.layoutJson(json.replace("320","3.2e2")));
        for(String invalid:new String[]{json.replace("\"x\"","\"\\u0078\""),json.replace("\"token\":","\"\\u0074oken\":\""+NONCE+"\",\"token\":"),json.replace("\"x\":-20","\"x\":-20,\"x\":-20"),json.replace("}",",}"),json.replace("-20","NaN"),json.replace("-20","/*geometry*/-20"),json.replace("-20","[-20]"),json.replace("\"x\"","'x'"),json.replace("\"x\":","x:"),json+"extra"}) check(!SiteWatchPolicy.layoutJson(invalid));
        for(String invalid:new String[]{json.replace("-20","\"-20\""),json.replace("\"visible\":true","\"visible\":\"true\""),json.replace("\"visible\":true","\"visible\":1"),json.replace("\"width\":320","\"width\":null"),json.replace("\"width\":320","\"unknown\":320")}) check(!SiteWatchPolicy.layoutJson(invalid));
        System.out.println("Native SiteWatch policy checks passed: " + checks);
    }
}
