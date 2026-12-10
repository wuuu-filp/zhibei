class Forest {
    constructor(stage, index) {
        this.root = stage.root;
        this.config = stage.config;
        this.loader = stage.loader;
        this.scene = stage.scene;
        this.stage = stage;
        this.index = index;

        this.trees = [...new Array(this.config.forest.size)];
        this.persons = [... new Array(this.config.forest.persons.count)];

        this.grounds = [];
        this.centerObjects = [];
        this.centerPersons = [];
        this.treePositions = [];
        this.centerTreeIndexes = new Set();
        this.workerFinished = false;
        this.initialLoaded = false;
        this.centralUnitSize = this.config.forest.ground || 70;
        this.gridUnits = this.config.forest.gridUnits || 3;
        this.outerSize = this.centralUnitSize * this.gridUnits;
        this.markerSphere = null;
        this.markerBlob = null;
        this.markerMaterial = null;
        this.targetDeltaE = 1.8;
        this.markerHighlightRed = false;
        this.spherePosition = { x: 0, z: 0 };

        this.workers = getWorkers();
        this.workersSubscriber = [];

        this.groundMaterial = new THREE.MeshLambertMaterial({
            color: 0xcbb27a,
            side: THREE.DoubleSide,
            map: this.createDesertGroundTexture()
        });

        this.treeMaterial = new THREE.MeshStandardMaterial({
            color: this.config.material.color.tree,
            roughness: 1.0,
            metalness: 0.3
        });

        this.twigMaterials = {
            'needle-leaf': new THREE.MeshStandardMaterial({
                color: this.config.material.color.twig,
                roughness: 1.0,
                metalness: 0.3,
                alphaTest: 0.1
            }),
            'broad-leaf': new THREE.MeshStandardMaterial({
                color: this.config.material.color.twig,
                roughness: 1.0,
                metalness: 0.3,
                alphaTest: 0.1
            })
        };

        this.bareTrees = this.config.forest.trees.bare === true;

        this.loaded = new Promise(async function (resolve) {
            // leaf textures are loaded up front so the bare/leaf toggle can rebuild trees without reload
            for (const type in this.twigMaterials) {
                this.twigMaterials[type].map = await this.loader.load('texture', `img/${type}.png`);
            }

            this.init();
            this.addGround();
            this.addMarkerSphere();
            this.addTrees();
            this.addPersons();
            this.update();

            // tree worker message
            this.workersMessage(async (finished) => {
                if (!finished) {
                    return;
                }

                // trees and persons finished
                await Promise.all(this.persons.map((p) => { return p.loaded; }));
                this.stage.status();

                if (!this.initialLoaded) {
                    this.initialLoaded = true;
                    resolve(this);
                }
            });
        }.bind(this));
    }

    init() {
        // TODO refactor position logic

        const sizeOuter = this.outerSize;

        // ground position constraints
        const treeMargin = 1;
        const treePositionMin = -sizeOuter / 2 + treeMargin;
        const treePositionMax = sizeOuter / 2 - treeMargin;

        // divide ground into grids
        const gridCount = Math.floor(Math.sqrt(this.config.forest.size));
        const gridSize = 2 * treePositionMax / gridCount;

        // calculate tree positions
        this.treePositions = [];
        for (let k = 0; k < 2; k++) {
            const treePositions = [];
            for (let i = 0; i < gridCount; i++) {
                for (let j = 0; j < gridCount; j++) {
                    // calculate min and max values within grid
                    const gridPositionMinX = treePositionMin + j * gridSize;
                    const gridPositionMaxX = treePositionMin + (j + 1) * gridSize;
                    const gridPositionMinZ = treePositionMin + i * gridSize;
                    const gridPositionMaxZ = treePositionMin + (i + 1) * gridSize;

                    // apply random position within grid
                    treePositions.push(new THREE.Vector3(
                        randomFloat(gridPositionMinX, gridPositionMaxX),
                        0.01,
                        randomFloat(gridPositionMinZ, gridPositionMaxZ)
                    ));
                }
            }

            // shuffle grid positions and append to existing
            this.treePositions = this.treePositions.concat(shuffle(treePositions, k));
        }
    }

    createDesertGroundTexture() {
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 512;
        const ctx = canvas.getContext('2d');

        let seed = 20261102 + this.index * 997;
        const rand = () => {
            seed = (seed * 16807) % 2147483647;
            return seed / 2147483647;
        };

        // sandy base
        ctx.fillStyle = '#cbb27a';
        ctx.fillRect(0, 0, 512, 512);

        // layer 1: large soft tonal patches (dune-scale variation)
        const broadShades = ['#dcc88f', '#b89e63', '#d3bc82', '#c2a66f'];
        for (let i = 0; i < 34; i++) {
            const x = rand() * 512;
            const y = rand() * 512;
            const r = 40 + rand() * 70;
            ctx.globalAlpha = 0.05 + rand() * 0.06;
            ctx.fillStyle = broadShades[Math.floor(rand() * broadShades.length)];
            ctx.beginPath();
            ctx.ellipse(x, y, r, r * (0.45 + rand() * 0.5), rand() * Math.PI, 0, Math.PI * 2);
            ctx.fill();
        }

        // layer 2: medium irregular blotches
        for (let i = 0; i < 130; i++) {
            const x = rand() * 512;
            const y = rand() * 512;
            const r = 3 + rand() * 10;
            ctx.globalAlpha = 0.05 + rand() * 0.08;
            ctx.fillStyle = rand() > 0.5 ? '#b89e63' : '#dcc88f';
            ctx.beginPath();
            ctx.ellipse(x, y, r, r * (0.5 + rand() * 0.6), rand() * Math.PI, 0, Math.PI * 2);
            ctx.fill();
        }

        // layer 3: fine sand grain, two faint tones
        for (let i = 0; i < 1800; i++) {
            const x = rand() * 512;
            const y = rand() * 512;
            ctx.globalAlpha = 0.05 + rand() * 0.09;
            ctx.fillStyle = rand() > 0.5 ? '#8a6f3f' : '#e6d39a';
            ctx.fillRect(x, y, 1, 1);
        }

        // layer 4: faint wind-aligned streaks
        const streakAngle = rand() * Math.PI;
        for (let i = 0; i < 70; i++) {
            const x = rand() * 512;
            const y = rand() * 512;
            const len = 12 + rand() * 26;
            ctx.globalAlpha = 0.04 + rand() * 0.05;
            ctx.strokeStyle = rand() > 0.5 ? '#a8894f' : '#e6d39a';
            ctx.lineWidth = 0.6 + rand() * 0.6;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + Math.cos(streakAngle) * len, y + Math.sin(streakAngle) * len);
            ctx.stroke();
        }

        // layer 5: sparse small pebbles with a soft offset shadow
        const pebblePalette = ['#9c8355', '#7d673e', '#a89161'];
        for (let i = 0; i < 30; i++) {
            const x = rand() * 512;
            const y = rand() * 512;
            const r = 1 + rand() * 2.2;
            ctx.globalAlpha = 0.18 + rand() * 0.22;
            ctx.fillStyle = '#6b5636';
            ctx.beginPath();
            ctx.ellipse(x + 0.8, y + 0.8, r, r * 0.7, rand() * Math.PI, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 0.25 + rand() * 0.25;
            ctx.fillStyle = pebblePalette[Math.floor(rand() * pebblePalette.length)];
            ctx.beginPath();
            ctx.ellipse(x, y, r, r * (0.6 + rand() * 0.5), rand() * Math.PI, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.globalAlpha = 1;
        const texture = new THREE.CanvasTexture(canvas);
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.repeat.set(5, 5);
        return texture;
    }

    createContactShadowTexture() {
        const canvas = document.createElement('canvas');
        canvas.width = 128;
        canvas.height = 128;
        const ctx = canvas.getContext('2d');
        const gradient = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
        gradient.addColorStop(0, 'rgba(40, 28, 12, 0.55)');
        gradient.addColorStop(0.6, 'rgba(40, 28, 12, 0.22)');
        gradient.addColorStop(1, 'rgba(40, 28, 12, 0)');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 128, 128);
        return new THREE.CanvasTexture(canvas);
    }

    workersMessage(callback) {
        this.workersSubscriber.push(callback);
    }

    getGround(size) {
        const geometry = new THREE.PlaneGeometry();
        geometry.rotateX(rad(90));

        const ground = new THREE.Mesh(geometry, this.groundMaterial);
        ground.scale.set(size, 1, size);
        ground.receiveShadow = true;

        setLayer(ground, this.stage.layer.ground);
        return ground;
    }

    getTree(index) {
        const seed = randomInt(0, this.config.forest.trees.homogeneity * 100, index);

        // merge config
        const config = {
            levels: this.config.forest.trees.levels,
            twigScale: this.config.forest.trees.twigScale,
            bare: this.bareTrees === true,
            ... this.config.forest.trees.branching,
            ... this.config.forest.trees.trunk
        };

        // add random config value noise 
        for (let key in config) {
            if (randomFloat(0.0, 1.0, seed) < 0.5) {
                config[key] = config[key] * randomFloat(this.config.forest.trees.homogeneity / 100, 1.0, seed);
            }
        }

        // set index and seed
        config.index = index;
        config.seed = seed;

        return config;
    }

    getPerson(index) {
        return {
            person: this.markerSphere,
            index,
            lastDirection: 0,
            loaded: Promise.resolve(this),
            setActivity: () => {},
            setTime: () => {},
            setPosition: (position) => this.markerSphere.position.copy(position),
            clear: async () => {},
            reset: async () => {}
        };
    }

    addGround() {
        // outer 3x3 ground; the central 1x1 plot is kept separately for visibility toggling
        const outer = this.getGround(this.outerSize);
        outer.position.y = -0.01;
        this.grounds.push(outer);
        this.scene.add(outer);

        const center = this.getGround(this.centralUnitSize);
        center.position.y = 0;
        this.grounds.push(center);
        this.centerObjects.push(center);
        this.scene.add(center);
    }

    isInCentralUnit(position) {
        const half = this.centralUnitSize / 2;
        return Math.abs(position.x) <= half && Math.abs(position.z) <= half;
    }

    setCentralUnitVisible(visible) {
        this.centerObjects.forEach((object) => {
            object.visible = visible;
        });
        this.centerTreeIndexes.forEach((index) => {
            if (this.trees[index]) {
                this.trees[index].visible = visible;
            }
        });
        this.centerPersons.forEach((person) => {
            if (person && person.person) {
                person.person.visible = visible;
            }
        });
    }

    addTrees() {
        this.bareTrees = this.config.forest.trees.bare === true;
        const workerConfigs = [];
        for (let i = 0; i < this.trees.length; i++) {
            workerConfigs.push(this.getTree(i));
        }

        // init workers
        this.workers.forEach((worker) => { worker.terminate(); });
        this.workers = getWorkers();

        // worker status
        let done = 0;
        this.stage.status('Loading', 0);

        // start workers
        splitArray(workerConfigs, this.workers.length).forEach((configs, i) => {
            this.workers[i].postMessage({
                method: 'getTrees',
                params: {
                    configs: configs,
                    chunks: 10
                }
            });

            this.workers[i].onmessage = ((e) => {
                const { trees } = e.data;

                trees.forEach((tree) => {
                    // tree trunk
                    const treeGeometry = new THREE.BufferGeometry();
                    treeGeometry.setAttribute('position', createFloatAttribute(tree.verts, 3));
                    treeGeometry.setAttribute('normal', normalizeAttribute(createFloatAttribute(tree.normals, 3)));
                    treeGeometry.setAttribute('uv', createFloatAttribute(tree.UV, 2));
                    treeGeometry.setIndex(createIntAttribute(tree.faces, 1));

                    // tree twigs
                    const twigGeometry = new THREE.BufferGeometry();
                    twigGeometry.setAttribute('position', createFloatAttribute(tree.vertsTwig, 3));
                    twigGeometry.setAttribute('normal', normalizeAttribute(createFloatAttribute(tree.normalsTwig, 3)));
                    twigGeometry.setAttribute('uv', createFloatAttribute(tree.uvsTwig, 2));
                    twigGeometry.setIndex(createIntAttribute(tree.facesTwig, 1));

                    // tree trunk and twigs
                    const treeGroup = new THREE.Group();
                    treeGroup.add(new THREE.Mesh(treeGeometry, this.treeMaterial));

                    // bare-tree mode: leaf twigs are hidden, leaving trunk and branches only
                    if (!this.bareTrees) {
                        let twigLeafType = this.config.forest.trees.type;
                        if (twigLeafType == 'mixed-leaf') {
                            twigLeafType = ['needle-leaf', 'broad-leaf'][randomInt(0, 1, tree.index)];
                        }
                        treeGroup.add(new THREE.Mesh(twigGeometry, this.twigMaterials[twigLeafType]));
                    }

                    // tree position
                    treeGroup.scale.multiplyScalar(3);
                    treeGroup.position.set(
                        this.treePositions[tree.index].x,
                        this.treePositions[tree.index].y,
                        this.treePositions[tree.index].z
                    );
                    treeGroup.rotateY(rad(randomInt(0, 360, tree.index)));

                    // update tree
                    if (this.trees[tree.index]) {
                        treeGroup.position.set(
                            this.trees[tree.index].position.x,
                            this.trees[tree.index].position.y,
                            this.trees[tree.index].position.z
                        );
                        this.scene.remove(this.trees[tree.index]);
                    }

                    // add tree
                    setLayer(treeGroup, this.stage.layer.trees);
                    this.trees[tree.index] = treeGroup;
                    this.scene.add(treeGroup);

                    if (this.isInCentralUnit(treeGroup.position)) {
                        this.centerTreeIndexes.add(tree.index);
                    }

                    // update workers status
                    this.stage.status('Loading', Math.round(++done * 100 / this.trees.length));
                });

                // workers finished
                const finished = this.trees.length == done;
                this.workerFinished = finished;
                this.workersSubscriber.forEach((callback) => { callback(finished); });
            }).bind(this);
        });

        // update ground
        this.update();
    }

    hexToRgb(hex) {
        const value = Number.isFinite(hex) ? hex : parseInt(String(hex).replace('#', '0x'), 16);
        return {
            r: (value >> 16) & 255,
            g: (value >> 8) & 255,
            b: value & 255
        };
    }

    rgbToXyz(rgb) {
        const linear = [rgb.r, rgb.g, rgb.b].map((channel) => {
            const c = channel / 255;
            return c > 0.04045 ? Math.pow((c + 0.055) / 1.055, 2.4) : c / 12.92;
        });
        return {
            x: (linear[0] * 0.4124564 + linear[1] * 0.3575761 + linear[2] * 0.1804375) * 100,
            y: (linear[0] * 0.2126729 + linear[1] * 0.7151522 + linear[2] * 0.0721750) * 100,
            z: (linear[0] * 0.0193339 + linear[1] * 0.1191920 + linear[2] * 0.9503041) * 100
        };
    }

    xyzToLab(xyz) {
        const white = { x: 95.047, y: 100.000, z: 108.883 };
        const f = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
        const fx = f(xyz.x / white.x);
        const fy = f(xyz.y / white.y);
        const fz = f(xyz.z / white.z);
        return {
            l: 116 * fy - 16,
            a: 500 * (fx - fy),
            b: 200 * (fy - fz)
        };
    }

    rgbToLab(hex) {
        return this.xyzToLab(this.rgbToXyz(this.hexToRgb(hex)));
    }

    labToRgb(lab) {
        const fy = (lab.l + 16) / 116;
        const fx = fy + lab.a / 500;
        const fz = fy - lab.b / 200;
        const inverse = (f) => {
            const f3 = f * f * f;
            return f3 > 0.008856 ? f3 : (f - 16 / 116) / 7.787;
        };
        const white = { x: 95.047, y: 100.000, z: 108.883 };
        const xyz = {
            x: inverse(fx) * white.x,
            y: inverse(fy) * white.y,
            z: inverse(fz) * white.z
        };
        const linearR = xyz.x / 100 * 3.2404541 + xyz.y / 100 * -1.5371385 + xyz.z / 100 * -0.4985314;
        const linearG = xyz.x / 100 * -0.9692660 + xyz.y / 100 * 1.8760108 + xyz.z / 100 * 0.0415560;
        const linearB = xyz.x / 100 * 0.0556434 + xyz.y / 100 * -0.2040259 + xyz.z / 100 * 1.0572252;
        const srgb = (c) => {
            const channel = clamp(c, 0, 1);
            return Math.round((channel > 0.0031308 ? 1.055 * Math.pow(channel, 1 / 2.4) - 0.055 : 12.92 * channel) * 255);
        };
        return { r: srgb(linearR), g: srgb(linearG), b: srgb(linearB) };
    }

    labDeltaE(lab1, lab2) {
        return Math.sqrt(
            Math.pow(lab1.l - lab2.l, 2) +
            Math.pow(lab1.a - lab2.a, 2) +
            Math.pow(lab1.b - lab2.b, 2)
        );
    }

    getVegetationReferenceLab() {
        // Desert has no foliage, so the marker matches against the ground only.
        return this.rgbToLab(this.config.material.color.ground);
    }

    computeMarkerColor() {
        const reference = this.getVegetationReferenceLab();
        const targetE = this.targetDeltaE;
        let best = null;
        let bestError = Infinity;
        let bestLab = null;
        let bestDarkness = -Infinity;

        for (let l = 10; l <= 70; l += 1) {
            for (let a = -30; a <= 30; a += 1) {
                for (let b = -30; b <= 30; b += 1) {
                    const candidate = { l, a, b };
                    const deltaE = this.labDeltaE(reference, candidate);
                    const error = Math.abs(deltaE - targetE);
                    // Keep ΔE at the target, but prefer the darker side of the
                    // reference and move along the opposite a/b direction.
                    const oppositeA = reference.a - candidate.a;
                    const oppositeB = reference.b - candidate.b;
                    const darkness = (reference.l - candidate.l) * 2 + oppositeA * oppositeA + oppositeB * oppositeB;
                    if (error < bestError || (error === bestError && darkness > bestDarkness)) {
                        bestError = error;
                        bestDarkness = darkness;
                        best = this.labToRgb(candidate);
                        bestLab = candidate;
                    }
                }
            }
        }

        const hex = ((best.r << 16) | (best.g << 8) | best.b) >>> 0;
        return { hex, lab: bestLab, reference, deltaE: this.labDeltaE(reference, bestLab) };
    }

    updateMarkerColor() {
        if (!this.markerMaterial) {
            return;
        }
        if (this.markerHighlightRed) {
            this.markerMaterial.color.setHex(0xff0000);
            this.config.material.color.person = 0xff0000;
            return { hex: 0xff0000 };
        }
        const color = this.computeMarkerColor();
        this.markerMaterial.color.setHex(color.hex);
        this.config.material.color.person = color.hex;
        return color;
    }

    setMarkerHighlightRed(enabled) {
        this.markerHighlightRed = !!enabled;
        this.updateMarkerColor();
    }

    addMarkerSphere() {
        const bounds = this.getMoveBounds();
        this.spherePosition.x = randomFloat(bounds.min, bounds.max);
        this.spherePosition.z = randomFloat(bounds.min, bounds.max);

        const geometry = new THREE.SphereGeometry(1.0, 24, 16);
        this.markerMaterial = new THREE.MeshStandardMaterial({
            color: 0x808080,
            roughness: 0.85,
            metalness: 0.1
        });
        this.markerSphere = new THREE.Mesh(geometry, this.markerMaterial);
        this.markerSphere.castShadow = true;
        setLayer(this.markerSphere, this.stage.layer.persons);
        this.scene.add(this.markerSphere);

        // soft contact shadow decal sitting just above the ground plane
        const blobGeometry = new THREE.PlaneGeometry(3.0, 3.0);
        blobGeometry.rotateX(-Math.PI / 2);
        const blobMaterial = new THREE.MeshBasicMaterial({
            map: this.createContactShadowTexture(),
            transparent: true,
            depthWrite: false,
            opacity: 0.5
        });
        this.markerBlob = new THREE.Mesh(blobGeometry, blobMaterial);
        this.markerBlob.position.y = 0.02;
        setLayer(this.markerBlob, this.stage.layer.persons);
        this.scene.add(this.markerBlob);

        this.moveMarkerToSlider();
        this.updateMarkerColor();
    }

    addPersons() {
        const loadedPersons = this.persons.map((person, i) => {
            const nextPerson = this.getPerson(i);
            this.persons[i] = nextPerson;
            return nextPerson.loaded.then(() => {
                if (this.isInCentralUnit(nextPerson.person.position)) {
                    this.centerPersons.push(nextPerson);
                }
            });
        });
        Promise.all(loadedPersons).then(() => this.syncSphereSliders());
    }

    getMoveBounds() {
        const margin = 1.5;
        return {
            min: -this.outerSize / 2 + margin,
            max: this.outerSize / 2 - margin
        };
    }

    clampPersonPosition(position) {
        const bounds = this.getMoveBounds();
        position.x = clamp(position.x, bounds.min, bounds.max);
        position.z = clamp(position.z, bounds.min, bounds.max);
        position.y = 1.0;
        return position;
    }

    syncSphereSliders() {
        if (!this.markerSphere) {
            return;
        }
        this.spherePosition.x = Number(this.markerSphere.position.x.toFixed(2));
        this.spherePosition.z = Number(this.markerSphere.position.z.toFixed(2));
    }

    moveMarkerToSlider() {
        if (!this.markerSphere) {
            return;
        }
        const position = this.clampPersonPosition(new THREE.Vector3(
            this.spherePosition.x,
            1.0,
            this.spherePosition.z
        ));
        this.markerSphere.position.copy(position);
        if (this.markerBlob) {
            this.markerBlob.position.x = position.x;
            this.markerBlob.position.z = position.z;
        }
    }

    removeTrees() {
        // remove all trees
        this.trees.forEach((tree) => { this.scene.remove(tree); });
        this.trees = [...new Array(this.config.forest.size)];
        this.centerTreeIndexes = new Set();
        this.workerFinished = false;

        // update positions
        this.init();
    }

    removePersons() {
        this.persons = [... new Array(this.config.forest.persons.count)];
        this.centerPersons = [];
        if (this.markerSphere) {
            this.markerSphere.visible = this.config.forest.persons.count > 0;
        }
        if (this.markerBlob) {
            this.markerBlob.visible = this.config.forest.persons.count > 0;
        }
    }

    async update() {
        const sizeOuter = this.outerSize;

        // ground position constraints
        const treeMargin = 1;
        const treePositionMin = -sizeOuter / 2 + treeMargin;
        const treePositionMax = sizeOuter / 2 - treeMargin;
        const centerVisible = this.config.forest.centerVisible !== false;
        this.setCentralUnitVisible(centerVisible);

        // hide trees outside margin area; central trees follow the toggle
        this.trees.forEach((tree) => {
            if (tree) {
                const treeInsideX = tree.position.x >= treePositionMin && tree.position.x <= treePositionMax;
                const treeInsideY = tree.position.z >= treePositionMin && tree.position.z <= treePositionMax;
                tree.visible = treeInsideX && treeInsideY;
                if (this.isInCentralUnit(tree.position)) {
                    tree.visible = centerVisible;
                }
            }
        });

        // update ground size
        this.grounds[0].scale.set(sizeOuter, 1, sizeOuter);
        this.grounds[1].scale.set(this.centralUnitSize, 1, this.centralUnitSize);
        this.grounds[1].visible = centerVisible;
    }

    async export(zip) {
        const forest = zip.folder('forest');

        // export trees
        const trees = { locations: [] };
        for (let i = 0; i < this.trees.length; i++) {
            const tree = this.trees[i];
            if (tree.visible) {
                const treeBox = new THREE.BoxHelper(tree);
                treeBox.geometry.computeBoundingBox();
                trees.locations.push({
                    tree: i + 1,
                    position: tree.position,
                    box: treeBox.geometry.boundingBox
                });
            }
        }
        trees.locations.forEach((location) => {
            location.position.y = 0.0;
            location.box.min.y = 0.0;
        });
        forest.file('trees.json', JSON.stringify(trees, null, 4));

        // export persons
        const persons = { tracks: [] };
        for (let i = 0; i < this.persons.length; i++) {
            const person = this.persons[i];
            persons.tracks = persons.tracks.concat(person.track);
        }
        persons.tracks.forEach((track) => {
            track.position.y = 0.0;
        });
        forest.file('persons.json', JSON.stringify(persons, null, 4));
    }

    async clear() {
        // clear all persons
        this.persons.forEach(async (person) => { await person.clear(); });
    }

    async reset() {
        await this.clear();
        await this.update();

        await sleep(100);
    }
}