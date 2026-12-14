import {readFileSync,writeFileSync} from "node:fs";
const storyboard="ios/App/App/Base.lproj/Main.storyboard";
const delegate="ios/App/App/AppDelegate.swift";
const view=readFileSync(storyboard,"utf8"), app=readFileSync(delegate,"utf8");
const target='customClass="NativizeSafeAreaController"';
const code="\nimport UIKit\nimport Capacitor\nimport WebKit\n\n@objc(NativizeSafeAreaController)\nfinal class NativizeSafeAreaController: CAPBridgeViewController {\n    override func capacitorDidLoad() {\n        super.capacitorDidLoad()\n        guard let web = webView else { return }\n        let container = UIView(frame: web.frame)\n        container.backgroundColor = UIColor(white: 0.06, alpha: 1)\n        view = container\n        web.scrollView.contentInsetAdjustmentBehavior = .never\n        web.translatesAutoresizingMaskIntoConstraints = false\n        container.addSubview(web)\n        let safe = container.safeAreaLayoutGuide\n        NSLayoutConstraint.activate([\n            web.topAnchor.constraint(equalTo: safe.topAnchor),\n            web.bottomAnchor.constraint(equalTo: safe.bottomAnchor),\n            web.leadingAnchor.constraint(equalTo: safe.leadingAnchor),\n            web.trailingAnchor.constraint(equalTo: safe.trailingAnchor)\n        ])\n    }\n    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }\n}\n";
if (view.includes(target) && app.includes(code)) process.exit(0);
const stock=/customClass="CAPBridgeViewController"\s+customModule="Capacitor"/g;
if (view.match(stock)?.length!==1 || app.includes("class NativizeSafeAreaController")) {
  throw Error("Custom iOS controller detected. Undo Fix overlap in Studio and use the native project's own safe area.");
}
writeFileSync(delegate,app+"\n"+code);
writeFileSync(storyboard,view.replace(stock,target));
