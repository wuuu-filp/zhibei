class Person {
    constructor(forest, index) {
        this.root = forest.root;
        this.config = forest.config;
        this.scene = forest.scene;
        this.stage = forest.stage;
        this.forest = forest;
        this.index = index;

        const outerSize = this.config.forest.ground * (this.config.forest.gridUnits || 3);
        const personMargin = 1;
        const personPositionMin = -outerSize / 2 + personMargin;
        const personPositionMax = outerSize / 2 - personMargin;

        this.initialPosition = new THREE.Vector3(
            randomFloat(personPositionMin, personPositionMax),
            1.0,
            randomFloat(personPositionMin, personPositionMax)
        );
        this.initialDirection = randomInt(0, 360, index);
        this.lastPosition = this.initialPosition.clone();
        this.lastDirection = this.initialDirection;
        this.track = [];

        this.loaded = new Promise(async function (resolve) {
            const sphereRadius = 1.0; // diameter = 2 m
            const sphereGeometry = new THREE.SphereGeometry(sphereRadius, 24, 16);
            this.surfaceMaterial = new THREE.MeshStandardMaterial({
                color: 0x808080,
                roughness: 0.85,
                metalness: 0.1
            });

            this.person = new THREE.Mesh(sphereGeometry, this.surfaceMaterial);
            this.setPosition(this.initialPosition, this.initialDirection);
            this.track.push({
                person: this.index + 1,
                position: this.initialPosition,
                direction: this.initialDirection,
                activity: 'sphere'
            });

            this.addPerson();
            this.update();
            resolve(this);
        }.bind(this));
    }

    addPerson() {
        setLayer(this.person, this.stage.layer.persons);
        this.scene.add(this.person);
    }

    setActivity() {
        // Sphere marker does not use human activity animations.
    }

    setTime(time) {
        // Sphere marker has no animation mixer; keep the API used by the simulator.
    }

    setPosition(position, direction) {
        this.lastPosition = position;
        this.lastDirection = direction;
        this.person.position.set(
            position.x,
            this.forest.terrainHeight(position.x, position.z) + 1.0,
            position.z
        );
    }

    async animate() {
        // Static sphere marker; keep an async animation hook for caller compatibility.
    }

    async update() {
        this.person.position.y = this.forest.terrainHeight(
            this.person.position.x,
            this.person.position.z
        ) + 1.0;
    }

    async clear() {
        this.setPosition(this.initialPosition, this.initialDirection);
        this.track = [{
            person: this.index + 1,
            position: this.initialPosition,
            direction: this.initialDirection,
            activity: 'sphere'
        }];
    }

    async remove() {
        this.scene.remove(this.person);
    }

    async reset() {
        await this.clear();
        await this.update();
        await sleep(100);
    }
}
