(function () {
  if (window.__spineMascotInitialized) return;
  window.__spineMascotInitialized = true;

  var BASE_PATH = "/spine/char066907/";
  var ATLAS_FILE = "char066907.atlas";
  var SKEL_FILE = "char066907.skel";
  var SKIN_NAME = "default";
  var STARTUP_SEQUENCE = [
    { animation: "motion", loop: false },
    { animation: "idle", loop: true }
  ];

  // Keep mobile clean (matches previous mobileDisplay: false)
  if (window.matchMedia && window.matchMedia("(max-width: 768px)").matches) {
    return;
  }

  function injectStyle() {
    if (document.getElementById("spine-mascot-style")) return;
    var style = document.createElement("style");
    style.id = "spine-mascot-style";
    style.textContent = [
      "#spine-mascot-wrap{",
      "  position:fixed;",
      "  right:8px;",
      "  bottom:0;",
      "  width:300px;",
      "  height:420px;",
      "  z-index:9;",
      "  pointer-events:none;",
      "  user-select:none;",
      "  -webkit-user-select:none;",
      "  transition:opacity 0.2s ease;",
      "}",
      "#spine-mascot-canvas{",
      "  width:100%;",
      "  height:100%;",
      "  display:block;",
      "  pointer-events:auto;",
      "  cursor:pointer;",
      "}",
      "body.mu #spine-mascot-wrap{opacity:0;}",
      "body.mu #spine-mascot-canvas{pointer-events:none;}",
      "@media screen and (max-width:768px){",
      "  #spine-mascot-wrap{display:none!important;}",
      "}"
    ].join("");
    document.head.appendChild(style);
  }

  function init() {
    if (!window.spine || !document.body) return;
    if (document.getElementById("spine-mascot-wrap")) return;

    injectStyle();

    var wrap = document.createElement("div");
    wrap.id = "spine-mascot-wrap";

    var canvas = document.createElement("canvas");
    canvas.id = "spine-mascot-canvas";
    wrap.appendChild(canvas);
    document.body.appendChild(wrap);

    var gl =
      canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: false, antialias: true }) ||
      canvas.getContext("webgl", { alpha: true, premultipliedAlpha: false, antialias: true });

    if (!gl) {
      wrap.remove();
      return;
    }

    var shader = spine.Shader.newTwoColoredTextured(gl);
    var batcher = new spine.PolygonBatcher(gl, true);
    var skeletonRenderer = new spine.SkeletonRenderer(gl);
    var mvp = new spine.Matrix4();
    var assetManager = new spine.AssetManager(gl, BASE_PATH);

    assetManager.loadTextureAtlas(ATLAS_FILE);
    assetManager.loadBinary(SKEL_FILE);

    var skeleton = null;
    var state = null;
    var bounds = null;
    var pma = false;
    var lastTime = performance.now() / 1000;
    var rafId = 0;

    function resize() {
      var rect = canvas.getBoundingClientRect();
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = Math.max(1, Math.round(rect.width * dpr));
      var h = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);

      if (bounds) {
        var padX = bounds.width * 0.08;
        var padTop = bounds.height * 0.06;
        var padBottom = 0;
        var contentW = bounds.width + padX * 2;
        var contentH = bounds.height + padTop + padBottom;
        var aspectCanvas = canvas.width / canvas.height;
        var aspectContent = contentW / contentH;

        var viewW = contentW;
        var viewH = contentH;
        if (aspectCanvas > aspectContent) {
          viewW = viewH * aspectCanvas;
        } else {
          viewH = viewW / aspectCanvas;
        }

        // Center horizontally, ground cleanly to the bottom edge
        var cx = bounds.x + bounds.width / 2;
        var bottomY = bounds.y - padBottom;
        var cy = bottomY + viewH / 2;

        mvp.ortho2d(cx - viewW / 2, cy - viewH / 2, viewW, viewH);
      }
    }

    function playStartupSequence() {
      if (!state || !skeleton) return;
      var hasMotion = false;
      var first = true;
      for (var i = 0; i < STARTUP_SEQUENCE.length; i++) {
        var step = STARTUP_SEQUENCE[i];
        if (!skeleton.data.findAnimation(step.animation)) continue;
        if (first) {
          state.setAnimation(0, step.animation, !!step.loop);
          first = false;
        } else {
          state.addAnimation(0, step.animation, !!step.loop, 0);
        }
        hasMotion = true;
      }
      if (!hasMotion && skeleton.data.animations.length > 0) {
        state.setAnimation(0, skeleton.data.animations[0].name, true);
      }
    }

    function render(nowMs) {
      rafId = requestAnimationFrame(render);
      if (document.hidden || !skeleton || !state) {
        lastTime = nowMs / 1000;
        return;
      }

      var now = nowMs / 1000;
      var delta = Math.min(Math.max(now - lastTime, 0), 0.1);
      lastTime = now;

      state.update(delta);
      state.apply(skeleton);
      skeleton.update(delta);
      skeleton.updateWorldTransform(spine.Physics.update);

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      shader.bind();
      shader.setUniformi(spine.Shader.SAMPLER, 0);
      shader.setUniform4x4f(spine.Shader.MVP_MATRIX, mvp.values);

      batcher.begin(shader);
      skeletonRenderer.premultipliedAlpha = pma;
      skeletonRenderer.draw(batcher, skeleton);
      batcher.end();

      shader.unbind();
    }

    assetManager
      .loadAll()
      .then(function () {
        var atlas = assetManager.require(ATLAS_FILE);
        var skelDataBytes = assetManager.require(SKEL_FILE);
        pma = !!(atlas.pages && atlas.pages[0] && atlas.pages[0].pma);

        var atlasLoader = new spine.AtlasAttachmentLoader(atlas);
        var skeletonBinary = new spine.SkeletonBinary(atlasLoader);
        skeletonBinary.scale = 1;
        var skeletonData = skeletonBinary.readSkeletonData(skelDataBytes);

        skeleton = new spine.Skeleton(skeletonData);
        if (skeletonData.findSkin(SKIN_NAME)) {
          skeleton.setSkinByName(SKIN_NAME);
          skeleton.setSlotsToSetupPose();
        }

        var stateData = new spine.AnimationStateData(skeletonData);
        stateData.defaultMix = 0;
        state = new spine.AnimationState(stateData);

        // Compute bounds from idle pose for steady framing
        if (skeletonData.findAnimation("idle")) {
          state.setAnimation(0, "idle", true);
          state.update(0);
          state.apply(skeleton);
        }
        skeleton.updateWorldTransform(spine.Physics.update);
        var offset = new spine.Vector2();
        var size = new spine.Vector2();
        skeleton.getBounds(offset, size, []);
        bounds = { x: offset.x, y: offset.y, width: size.x, height: size.y };

        // Start actual sequence (motion once -> idle loop)
        playStartupSequence();
        state.update(0);
        state.apply(skeleton);
        skeleton.updateWorldTransform(spine.Physics.update);

        window.addEventListener("resize", resize, { passive: true });
        resize();

        // Click to replay entrance motion -> back to idle
        canvas.addEventListener("click", function () {
          if (skeletonData.findAnimation("motion") && skeletonData.findAnimation("idle")) {
            state.setAnimation(0, "motion", false);
            state.addAnimation(0, "idle", true, 0);
          }
        });

        // Expose minimal debug handle
        window.__spineMascot = {
          bounds: bounds,
          pma: pma,
          animations: skeletonData.animations.map(function (a) {
            return a.name;
          }),
          skins: skeletonData.skins.map(function (sk) {
            return sk.name;
          }),
          play: function (name, loop) {
            if (skeletonData.findAnimation(name)) {
              state.setAnimation(0, name, !!loop);
            }
          }
        };

        lastTime = performance.now() / 1000;
        rafId = requestAnimationFrame(render);
      })
      .catch(function (err) {
        console.error("[SpineMascot] Failed to load char066907:", err);
        wrap.remove();
        if (rafId) cancelAnimationFrame(rafId);
      });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
