class Stage {
    constructor(root, config, loader) {
        this.root = root;
        this.config = config;
        this.loader = loader;

        this.name = document.title;
        this.layer = {
            ground: 1,
            trees: 2,
            persons: 3,
            drone: 4,
            camera: 5
        };

        this.loaded = new Promise(async function (resolve) {
            const path = 'font/opensans.json';
            const font = await this.loader.load('font', path);

            this.fov = this.config.stageCamera ? this.config.stageCamera.fov : 60;
            this.font = font;
            this.scene = new THREE.Scene();

            // stage directional light
            this.directionalLight = new THREE.DirectionalLight(0xffffff, 1.0);
            this.directionalLight.position.set(100, 100, 100);
            this.directionalLight.castShadow = true;
            this.directionalLight.shadow.mapSize.set(2048, 2048);
            this.directionalLight.shadow.camera.left = -260;
            this.directionalLight.shadow.camera.right = 260;
            this.directionalLight.shadow.camera.top = 260;
            this.directionalLight.shadow.camera.bottom = -260;
            this.directionalLight.shadow.camera.near = 1;
            this.directionalLight.shadow.camera.far = 500;
            this.directionalLight.shadow.bias = -0.0005;
            this.directionalLight.shadow.camera.updateProjectionMatrix();

            // stage ambient light
            this.ambientLight = new THREE.AmbientLight(0xffffff, 0.8);

            // stage camera
            this.camera = new THREE.PerspectiveCamera(this.fov, this.root.clientWidth / this.root.clientHeight, 0.1, 1000);
            this.camera.add(this.directionalLight);
            this.camera.add(this.ambientLight);
            this.scene.add(this.camera);

            // stage camera layers
            Object.values(this.layer).forEach((layer) => {
                this.camera.layers.enable(layer);
            });

            // renderer
            this.renderer = new THREE.WebGLRenderer({ logarithmicDepthBuffer: true, preserveDrawingBuffer: true, antialias: true });
            this.renderer.setPixelRatio(window.devicePixelRatio);
            this.renderer.shadowMap.enabled = true;
            this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

            // controls
            this.controls = new THREE.MapControls(this.camera, this.renderer.domElement);
            this.controls.minDistance = 0.1;
            this.controls.maxDistance = 500;
            this.controls.enablePan = true;

            // user interface
            this.stats = new Stats();
            this.root.querySelector('#info').append(this.stats.dom);
            this.root.querySelector('#stage').append(this.renderer.domElement);

            // reset stage
            this.reset();

            // animations
            this.animate = this.animate.bind(this);
            requestAnimationFrame(this.animate);

            // events
            this.update = this.update.bind(this);
            window.addEventListener('resize', this.update);

            resolve(this);
        }.bind(this));
    }

    status(message, percent) {
        let status = this.name;
        if (message) {
            status = getType(percent) === 'number' ? `${message} (${percent}%)` : message;
        }
        document.title = status;
    }

    async animate() {
        await this.render();
        requestAnimationFrame(this.animate);
    }

    async render() {
        this.stats.begin();
        this.controls.update();
        this.renderer.render(this.scene, this.camera);
        this.stats.end();
    }

    async update() {
        this.renderer.setSize(this.root.clientWidth, this.root.clientHeight);
        this.camera.aspect = this.root.clientWidth / this.root.clientHeight;
        this.camera.updateProjectionMatrix();
    }

    async export(zip) {
        const stage = zip.folder('stage');

        // navigator
        const navigator = {};
        for (let key in window.navigator) {
            if (['string', 'array', 'number'].includes(getType(window.navigator[key]))) {
                navigator[key] = window.navigator[key];
            }
        }

        // client
        const client = {
            stage: {
                clientWidth: this.root.clientWidth,
                clientHeight: this.root.clientHeight
            },
            screen: {
                width: window.screen.width,
                height: window.screen.height,
                availWidth: window.screen.availWidth,
                availHeight: window.screen.availHeight,
                devicePixelRatio: window.devicePixelRatio
            },
            intl: {
                dateTimeFormat: Intl.DateTimeFormat().resolvedOptions(),
                numberFormat: Intl.NumberFormat().resolvedOptions()
            },
            location: window.location,
            navigator: navigator
        };

        // export config
        stage.file('client.json', JSON.stringify(client, null, 4));

        // export image
        const image = canvasImage(this.renderer.domElement);
        stage.file('image.png', image, { base64: true });
    }

    applyStageCamera() {
        const cam = this.config.stageCamera || {};
        const height = Math.max(1, Number.isFinite(cam.height) ? cam.height : 70);
        const pitch = Math.min(89, Math.max(1, Number.isFinite(cam.pitch) ? cam.pitch : 90));
        const yaw = Number.isFinite(cam.yaw) ? cam.yaw : 0;
        const fov = Number.isFinite(cam.fov) ? cam.fov : this.fov;
        const targetX = Number.isFinite(cam.targetX) ? cam.targetX : 0;
        const targetZ = Number.isFinite(cam.targetZ) ? cam.targetZ : 0;
        const target = new THREE.Vector3(targetX, 0, targetZ);
        const visibleGroundSize = Math.max(1, Number.isFinite(cam.visibleGroundSize) ? cam.visibleGroundSize : this.config.forest.ground || 100);

        this.camera.fov = fov;
        this.camera.up.set(0, 1, 0);

        // height is the camera's altitude above the ground plane; pitch is the
        // depression angle below horizontal, so 90° means a straight-down view.
        const pitchRad = rad(pitch);
        const yawRad = rad(yaw);
        // Pitch is the depression angle below horizontal: 0° looks horizontal,
        // 90° looks straight down. horizontal = height / tan(pitch).
        const horizontal = height / Math.max(0.05, Math.tan(pitchRad));
        this.camera.position.set(
            targetX + horizontal * Math.sin(yawRad),
            height,
            targetZ + horizontal * Math.cos(yawRad)
        );
        this.controls.maxDistance = Math.max(this.controls.maxDistance, visibleGroundSize * 3);
        this.camera.lookAt(target);
        this.controls.target.copy(target);
        this.camera.updateProjectionMatrix();
        this.update();
        this.render();
    }

    async reset() {
        this.applyStageCamera();

        // reset status
        await sleep(100);
    }
}