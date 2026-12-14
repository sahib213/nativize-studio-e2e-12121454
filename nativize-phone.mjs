import fs from "node:fs";
import {execFileSync} from "node:child_process";
(function patch(fs, exec, p, platforms) {
    const read = file => fs.readFileSync(file, "utf8");
    const write = (file, body) => fs.writeFileSync(file, body);
    const selected = process.argv[2];
    const links = p.auth || p.links;
    const iosDir = "ios/App/App/";
    const androidDir = "android/app/src/main/";
    const marker = "nativize-phone.js";
    function install(platform) {
      const dir = platform === "ios" ? iosDir + "public/" : androidDir + "assets/public/";
      const html = dir + "index.html";
      let page = read(html);
      if (!/<head\b[^>]*>/i.test(page)) {
        page = page.replace(/^(\s*(?:<!doctype[^>]*>\s*)?(?:<html\b[^>]*>\s*)?)/i, "$1<head></head>");
      }
      if (platform === "android" && p.androidInsets) {
        const viewport = /<meta\b[^>]*\bname\s*=\s*["']viewport["'][^>]*>/i;
        if (viewport.test(page)) {
          page = page.replace(viewport, tag => tag.replace(/viewport-fit\s*=\s*cover/ig,"viewport-fit=contain"));
        } else {
          page = page.replace(/<head\b[^>]*>/i, '$&<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=contain">');
        }
        const config = androidDir+"assets/capacitor.config.json";
        if (fs.existsSync(config)) {
          const data = JSON.parse(read(config));
          data.plugins ||= {};
          data.plugins.SystemBars = {...data.plugins.SystemBars, insetsHandling:"native", initialViewportFitValueHint:"contain"};
          write(config, JSON.stringify(data,null,2));
        }
      }
      const tag = '<script defer src="/nativize-phone.js"></script>';
      if (!page.includes(tag)) {
        if (fs.existsSync(dir+marker)) throw Error("Your app already has a nativize-phone.js file.");
        page = page.replace(/<head\b[^>]*>/i, "$&"+tag);
      }
      write(dir+marker,read("nativize-phone-runtime.js"));
      write(html,page);
    }
    function androidLinks() {
      const file = androidDir+"AndroidManifest.xml";
      let xml = read(file);
      const main = /<activity\b[^>]*android:name="[^"]*\.MainActivity"[^>]*>[\s\S]*?<\/activity>/g;
      if (xml.match(main)?.length !== 1) throw Error("Phone links need a standard Android MainActivity.");
      const block = '<intent-filter android:autoVerify="true">\n'+
        '<action android:name="android.intent.action.VIEW"/>\n'+
        '<category android:name="android.intent.category.DEFAULT"/>\n'+
        '<category android:name="android.intent.category.BROWSABLE"/>\n'+
        '<data android:scheme="https" android:host="'+p.host+'"/>\n'+
        (p.auth ? '<data android:path="/auth/callback"/>\n' : "")+
        (p.links ? '<data android:pathPrefix="/app/"/>\n' : "")+
        '</intent-filter>';
      if (xml.includes(block)) return;
      if (xml.includes('android:host="'+p.host+'"')) throw Error("This domain is already configured in AndroidManifest.xml.");
      write(file,xml.replace(main,m => m.replace("</activity>",block+"\n</activity>")));
    }
    function iosLinks() {
      const file = "ios/App/App.xcodeproj/project.pbxproj";
      let project = read(file);
      const key = "CODE_SIGN_ENTITLEMENTS = App/App.entitlements;";
      const bundle = /PRODUCT_BUNDLE_IDENTIFIER\s*=[^;]+;/g;
      if (project.match(bundle)?.length !== 2) throw Error("Phone links need standard Debug and Release bundle settings.");
      if (/CODE_SIGN_ENTITLEMENTS\s*=/.test(project)) {
        const settings = project.match(/CODE_SIGN_ENTITLEMENTS\s*=[^;]*;/g) || [];
        if (settings.some(line=>line!==key)) throw Error("Use your existing custom iOS entitlements to add associated domains.");
        if (settings.length !== 2) throw Error("Configure App/App.entitlements for both Debug and Release before enabling phone links.");
      } else {
        project = project.replace(bundle,key+"\n\t\t\t\t$&");
      }
      const ent = iosDir+"App.entitlements";
      const plist = (...args) => exec("plutil",args,{encoding:"utf8"});
      const data = fs.existsSync(ent) ? JSON.parse(plist("-convert","json","-o","-",ent)) : {};
      const domains = data["com.apple.developer.associated-domains"] ||= [];
      if (!domains.includes("applinks:"+p.host)) domains.push("applinks:"+p.host);
      const xml = exec("plutil",["-convert","xml1","-o","-","-"],{input:JSON.stringify(data)});
      write(ent,xml);
      write(file,project);
    }
    function swipe() {
      const file = iosDir+"Base.lproj/Main.storyboard", delegate = iosDir+"AppDelegate.swift";
      const view = read(file), swift = read(delegate);
      const stock = /customClass="CAPBridgeViewController"\s+customModule="Capacitor"/g;
      const target = 'customClass="NativizeSwipeController"';
      const code = "\nimport WebKit\n@objc(NativizeSwipeController)\nfinal class NativizeSwipeController: CAPBridgeViewController {\n    override func capacitorDidLoad() {\n        super.capacitorDidLoad()\n        webView?.allowsBackForwardNavigationGestures = true\n    }\n}\n";
      if (view.includes(target) && swift.includes(code)) return;
      if (view.includes('customClass="NativizeSafeAreaController"') && swift.includes("allowsBackForwardNavigationGestures = true")) return;
      if (view.match(stock)?.length !== 1 || swift.includes("class NativizeSwipeController")) throw Error("A custom iOS controller is already managing navigation. Turn off iPhone swipe-back.");
      write(delegate,swift+code);
      write(file,view.replace(stock,target));
    }
    const targets = platforms.filter(platform => !selected || selected === platform);
    // Check every selected platform before writing any native files.
    for (const platform of targets) {
      const config = (platform === "ios" ? iosDir : androidDir+"assets/")+"capacitor.config.json";
      if (fs.existsSync(config) && JSON.parse(read(config)).server?.url !== undefined) {
        throw Error("Phone behavior requires packaged assets. Remove server.url from the "+platform+" Capacitor configuration and sync again.");
      }
    }
    for (const platform of targets) {
      if (platform === "android" && links) androidLinks();
      if (platform === "ios" && links) iosLinks();
      if (platform === "ios" && p.swipe) swipe();
      install(platform);
    }
  })(fs,execFileSync,{
  "keyboard": true,
  "androidInsets": true,
  "recovery": true,
  "offline": true
},[
  "ios",
  "android"
]);
