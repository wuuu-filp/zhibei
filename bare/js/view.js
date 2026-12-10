class View {
    constructor(root, config, presets) {
        this.root = root;
        this.config = config;
        this.presets = presets;
        this.loader = new Loader();

        // init stage
        this.stage = new Stage(this.root, this.config, this.loader);
        this.stage.loaded.then(() => {

            // init dom
            this.splitter(['#top', '#bottom']);
            this.background(this.config.material.color.background);

            // init objects; bare version skips the drone and its capture camera
            this.forest = new Forest(this.stage, 0);
            this.forest.loaded.then(() => {
                this.controls(this.root.querySelector('#controls'), presets);
                this.update({ type: 'loaded' });
            });

            // init events
            window.addEventListener('hashchange', (event) => {
                this.update(event);
            });
        });
    }

    splitter(container) {
        const options = {
            gutterSize: 5,
            sizes: [80, 20],
            minSize: [0, 0],
            cursor: 'ns-resize',
            direction: 'vertical',
            onDrag: () => { this.stage.update(); },
            gutter: () => {
                const gutter = document.createElement('div');
                gutter.id = 'gutter';
                return gutter;
            }
        };

        // init split
        Split(container, options);

        // update stage
        this.stage.update();
    }

    background(color) {
        // canvas background
        this.stage.renderer.setClearColor(color);

        // document background
        document.body.style.backgroundColor = hexColor(color);

        // github source hyperlink
        this.root.querySelector('#source').style.display = 'flex';
    }

    controls(root) {
        root.querySelectorAll('.dg').forEach((panel) => panel.remove());
        const bound = this.config.forest.ground / 2;

        // gui root
        this.gui = new dat.GUI({ autoPlace: false, width: 320 });
        this.gui.closed = !!getLocalStorage('gui').closed;
        this.gui.useLocalStorage = false;
        root.append(this.gui.domElement);

        // stage camera folder (observation camera only; does not regenerate trees)
        this.config.stageCamera = this.config.stageCamera || {
            height: 70.0,
            pitch: 90.0,
            yaw: 0.0,
            fov: 60.0,
            targetX: 0.0,
            targetZ: 0.0
        };
        const stageCameraFolder = this.gui.addFolder('stage camera');
        stageCameraFolder.closed = false;
        const stageCamera = this.config.stageCamera;
        stageCameraFolder.add(stageCamera, 'height', 1, 200, 1).onChange(() => this.stage.applyStageCamera()).listen();
        stageCameraFolder.add(stageCamera, 'pitch', 10, 90, 1).onChange(() => this.stage.applyStageCamera()).listen();
        stageCameraFolder.add(stageCamera, 'yaw', -180, 180, 1).onChange(() => this.stage.applyStageCamera()).listen();
        stageCameraFolder.add(stageCamera, 'fov', 10, 120, 1).onChange(() => this.stage.applyStageCamera()).listen();
        stageCameraFolder.add(stageCamera, 'targetX', -bound, bound, 0.5).onChange(() => this.stage.applyStageCamera()).listen();
        stageCameraFolder.add(stageCamera, 'targetZ', -bound, bound, 0.5).onChange(() => this.stage.applyStageCamera()).listen();
        stageCameraFolder.domElement.style.display = 'block';

        // forest folder
        const forestFolder = this.gui.addFolder('forest');
        const forestFolders = [
            forestFolder.add(this.config.forest, 'size', 0, 6000, 1),
            forestFolder.add(this.config.forest, 'ground', 10, 500, 1)
        ];
        forestFolder.add(this.config.forest, 'centerVisible').name('show central 1 ha').onChange(() => {
            this.forest.setCentralUnitVisible(this.config.forest.centerVisible);
        });

        // forest folders
        forestFolders.forEach((folder) => {
            folder.onFinishChange(() => {
                this.forest.removeTrees();
                this.forest.addTrees();
                this.forest.removePersons();
                this.forest.addPersons();
            });
        });

        // trees folder
        const treesFolder = forestFolder.addFolder('trees');
        const treesFolders = [
            treesFolder.add(this.config.forest.trees, 'levels', 0, 10, 1),
            treesFolder.add(this.config.forest.trees, 'twigScale', 0.0, 1.0, 0.05),
            treesFolder.add(this.config.forest.trees, 'homogeneity', 50, 100, 1),
            treesFolder.add(this.config.forest.trees, 'type', ['needle-leaf', 'broad-leaf', 'mixed-leaf'])
        ];
        treesFolder.add(this.config.forest.trees, 'bare').name('bare branches only').onChange(() => {
            this.forest.removeTrees();
            this.forest.addTrees();
        });

        // branching folder
        const branchingFolder = treesFolder.addFolder('branching');
        const branchingFolders = [
            branchingFolder.add(this.config.forest.trees.branching, 'initialBranchLength', 0.1, 1.0, 0.05),
            branchingFolder.add(this.config.forest.trees.branching, 'lengthFalloffFactor', 0.1, 1.0, 0.05),
            branchingFolder.add(this.config.forest.trees.branching, 'lengthFalloffPower', 0.1, 1.5, 0.05),
            branchingFolder.add(this.config.forest.trees.branching, 'clumpMax', 0.0, 1.0, 0.05),
            branchingFolder.add(this.config.forest.trees.branching, 'clumpMin', 0.0, 1.0, 0.05),
            branchingFolder.add(this.config.forest.trees.branching, 'branchFactor', 2.0, 4.0, 0.05),
            branchingFolder.add(this.config.forest.trees.branching, 'dropAmount', -1.0, 1.0, 0.05),
            branchingFolder.add(this.config.forest.trees.branching, 'growAmount', -1.0, 1.0, 0.05),
            branchingFolder.add(this.config.forest.trees.branching, 'sweepAmount', -1.0, 1.0, 0.05)
        ];

        // trunk folder
        const trunkFolder = treesFolder.addFolder('trunk');
        const trunkFolders = [
            trunkFolder.add(this.config.forest.trees.trunk, 'maxRadius', 0.05, 0.5, 0.05),
            trunkFolder.add(this.config.forest.trees.trunk, 'climbRate', 0.05, 2.0, 0.05),
            trunkFolder.add(this.config.forest.trees.trunk, 'trunkKink', 0.0, 0.5, 0.05),
            trunkFolder.add(this.config.forest.trees.trunk, 'treeSteps', 0.0, 20.0, 0.05),
            trunkFolder.add(this.config.forest.trees.trunk, 'taperRate', 0.7, 1.0, 0.05),
            trunkFolder.add(this.config.forest.trees.trunk, 'radiusFalloffRate', 0.5, 0.9, 0.05),
            trunkFolder.add(this.config.forest.trees.trunk, 'twistRate', 0.0, 20.0, 1),
            trunkFolder.add(this.config.forest.trees.trunk, 'trunkLength', 0.1, 5.0, 0.05)
        ];

        // trees folders
        [treesFolders, branchingFolders, trunkFolders].forEach((folders) => {
            folders.forEach((folder) => {
                folder.onChange(() => {
                    this.forest.addTrees();
                });
            });
        });

        // persons folder
        const personsFolder = forestFolder.addFolder('persons');
        const moveBounds = this.forest.getMoveBounds();
        personsFolder.add(this.forest.spherePosition, 'x', moveBounds.min, moveBounds.max, 0.5)
            .name('sphere X')
            .onChange(() => this.forest.moveMarkerToSlider())
            .listen();
        personsFolder.add(this.forest.spherePosition, 'z', moveBounds.min, moveBounds.max, 0.5)
            .name('sphere Z')
            .onChange(() => this.forest.moveMarkerToSlider())
            .listen();
        personsFolder.add(this.config.forest.persons, 'count', 0, 50, 1).onChange(() => {
            this.forest.removePersons();
            this.forest.addPersons();
        });

        // activities folder
        const activitiesFolder = personsFolder.addFolder('activities');
        Object.keys(this.config.forest.persons.activities).forEach((activity) => {
            activitiesFolder.add(this.config.forest.persons.activities, activity).onFinishChange(() => {
                this.forest.persons.forEach((person) => { person.setActivity(); });
            });
        });

        // material folder
        const materialFolder = this.gui.addFolder('material');

        // color folder
        const colorFolder = materialFolder.addFolder('color');
        colorFolder.addColor(this.config.material.color, 'tree').onChange((v) => {
            this.forest.treeMaterial.color.setHex(v);
        });
        colorFolder.addColor(this.config.material.color, 'twig').onChange((v) => {
            Object.values(this.forest.twigMaterials).forEach((material) => {
                material.color.setHex(v);
            });
            this.forest.updateMarkerColor();
        });
        colorFolder.addColor(this.config.material.color, 'ground').onChange((v) => {
            this.forest.groundMaterial.color.setHex(v);
            this.forest.updateMarkerColor();
        });
        colorFolder.add(this.forest, 'markerHighlightRed')
            .name('sphere red highlight')
            .onChange((enabled) => this.forest.setMarkerHighlightRed(enabled));
        const personColorControl = colorFolder.addColor(this.config.material.color, 'person')
            .name('sphere auto ΔE≈1.8')
            .listen();
        personColorControl.onChange(() => {
            this.forest.updateMarkerColor();
        });
        colorFolder.addColor(this.config.material.color, 'background').onChange(this.background.bind(this));

        // config preset
        this.gui.add(this.config, 'preset', this.presets).onChange((preset) => {
            this.gui.load.preset = preset;
            window.location.reload();
        });

        // config actions
        this.gui.add(this, 'export');
        this.gui.add(this, 'reset');
    }

    async update(event) {
        // get config from hash
        const hash = getHash();

        // set config from hash
        const changed = await setConfig(this.config, hash);

        // check event type
        const loadEvent = event.type === 'loaded';
        const hashEvent = event.type === 'hashchange';
        const changeEvent = loadEvent || (hashEvent && changed);
        if (!changeEvent) {
            return;
        }

        // update forest
        await this.forest.update();

        // reset persons
        this.forest.persons.forEach((person) => { person.setActivity(); });
        await sleep(100);

        // execute capture
        if ('capture' in hash) {
            await this.capture();
        }

        // execute export
        if ('export' in hash) {
            await this.export();
        }

        // execute reset
        if ('reset' in hash) {
            await this.reset();
        }
    }

    async capture() {
        const date = new Date().yyyymmddhhmmss();

        // reset stage camera
        await this.stage.reset();

        // export zip file
        await this.export(date);
    }

    async export(date) {
        const zip = new JSZip();
        const zipName = `${this.stage.name}-${date || new Date().yyyymmddhhmmss()}.zip`;

        // export status
        this.stage.status('Exporting', 0);

        // add folders
        await this.stage.export(zip);
        await this.forest.export(zip);

        // add config file
        zip.file('config.json', JSON.stringify(this.config, null, 4));

        // compression status
        this.stage.status('Compressing', 0);

        // generate zip file
        await zip.generateAsync({
            type: 'blob',
            compression: 'DEFLATE',
            compressionOptions: { level: 6 }
        }, (zipMeta) => {
            this.stage.status('Compressing', Math.round(zipMeta.percent));
        }).then((zipData) => {
            // compression finished
            this.stage.status();

            // download zip file
            saveAs(zipData, zipName);

            // update hash for next array value
            const next = getHash('next') | 0;
            setHash('next', next + 1);
        });
    }

    async reset() {
        await this.forest.reset();
    }
}

document.addEventListener('DOMContentLoaded', async () => {
    // make Math.random() globally predictable
    Math.seedrandom(document.title);

    // load preset and config
    const preset = await getPreset(configs);
    const config = await getConfig(preset);

    // init view
    new View(document.querySelector('#top'), config, configs);
});
