# 手势圣诞树 · Gesture Christmas Tree

用摄像头手势装饰圣诞树，在极光、银河和诗句之间体验冬夜。

在线体验：https://cosmos4ever-eva.github.io/gesture-christmas-tree/

## 玩法

- 伸出 0–5 根手指逐级点亮灯串、彩球、糖果、光带和星星。
- 完成装饰后，张开手再握拳触发飘雪。
- 完成装饰后，食指和中指比耶触发流星雨。
- 页面按钮可直接演示；点击 0 重新开始。

摄像头需在 HTTPS 或 localhost 下使用，且不能被其他程序占用。画面在浏览器内通过 MediaPipe 处理，应用不上传或保存摄像头视频。首次使用需联网加载模型和依赖；识别效果受光照、姿态及设备影响。

## 本地运行

```sh
python -m http.server 8080 --directory dist
```

打开 http://localhost:8080 。无需构建，使用 HTML、CSS、JavaScript、SVG 和 Canvas。

## 字体与诗作

猫啃珠圆体：猫啃网、Little White Dog、频凡，基于标小智龙珠体，SIL Open Font License 1.1。字体内包含授权元数据，附带 `dist/fonts/OFL.txt`；来源 https://www.maoken.com/freefonts/17948.html ，字体文件分发来源 https://fontx.cn/fonts/559 。

引用辛弃疾《青玉案·元夕》、查慎行《舟夜书所见》、张孝祥《念奴娇·过洞庭》、唐温如《题龙阳县青草湖》，页面逐句标注作者和篇名。

依赖：MediaPipe Tasks Vision 1.3.0、Google 托管的 Hand Landmarker 模型、Google Fonts；各自遵循其授权。
