import * as THREE from 'three';

/** Larger family motorhome with a visible, furnished cabin and warm tan/blue/orange livery. */
export class RVModel {
  root = new THREE.Group();
  private wheels: THREE.Mesh[] = [];
  private steerWheels: THREE.Group[] = [];
  private steeringWheel: THREE.Group;
  private sideDoor!: THREE.Group;
  private doorOpen = false;

  constructor() {
    const tan = new THREE.MeshStandardMaterial({color:0xd8c09a,roughness:0.48});
    const cream = new THREE.MeshStandardMaterial({color:0xf0e5d2,roughness:0.55});
    const blue = new THREE.MeshStandardMaterial({color:0x246b9c,roughness:0.38,metalness:0.08});
    const orange = new THREE.MeshStandardMaterial({color:0xe97832,roughness:0.45});
    const glass = new THREE.MeshStandardMaterial({color:0x8cc9df,roughness:0.12,metalness:0.12,transparent:true,opacity:0.42});
    const dark = new THREE.MeshStandardMaterial({color:0x26313a,roughness:0.7});
    const wood = new THREE.MeshStandardMaterial({color:0xb98554,roughness:0.82});
    const cushion = new THREE.MeshStandardMaterial({color:0x3c7893,roughness:0.9});
    const white = new THREE.MeshStandardMaterial({color:0xf5f1e8,roughness:0.85});
    const metal = new THREE.MeshStandardMaterial({color:0xb7c1c6,metalness:0.65,roughness:0.28});
    const tire = new THREE.MeshStandardMaterial({color:0x191c20,roughness:0.95});
    const rim = new THREE.MeshStandardMaterial({color:0xcbd2d4,metalness:0.65,roughness:0.3});
    const box=(w:number,h:number,d:number,mat:THREE.Material,x=0,y=0,z=0,parent:THREE.Object3D=this.root)=>{
      const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
    };
    const cylinder=(r:number,h:number,mat:THREE.Material,x:number,y:number,z:number)=>{
      const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,16),mat);m.position.set(x,y,z);m.castShadow=true;this.root.add(m);return m;
    };

    // Main coach shell: open window bands make the interior readable from outside.
    box(4.25,0.42,13.4,tan,0,0.48,0); // chassis
    // The cabin is built from separate wall sections rather than a solid box,
    // leaving real window openings and a walk-through side doorway.
    box(4.05,0.20,13.1,blue,0,2.43,0); // roofline stripe
    box(3.95,0.22,13.0,cream,0,3.16,-0.05); // roof cap
    box(4.08,0.28,13.15,orange,0,0.62,0);
    // Front cab / sloped nose
    box(3.95,1.5,2.45,tan,0,1.6,7.05);
    const windshield=box(3.35,1.08,0.12,glass,0,2.28,8.28);windshield.rotation.x=-0.14;
    box(3.9,0.28,0.38,dark,0,0.66,8.34);
    box(0.65,0.35,0.12,white,-1.35,1.0,8.42);box(0.65,0.35,0.12,white,1.35,1.0,8.42);
    box(3.9,0.28,0.38,dark,0,0.66,-6.72);
    // Side window openings with broad blue frames; transparent glass keeps furnishings visible.
    for(const side of [-1,1]){
      // Wall pillars between windows; the center-left section is left open for the door.
      for(const [z,d] of [[-5.82,1.16],[-3.25,0.42],[3.25,0.42],[5.82,1.16]] as const)
        box(0.12,1.48,d,tan,side*2.04,1.92,z);
      for(const z of [-4.3,-2.15,2.15,4.3]){
        box(0.10,0.92,1.72,glass,side*2.035,1.98,z);
        box(0.16,0.09,1.82,blue,side*2.06,2.48,z);
        box(0.16,0.09,1.82,blue,side*2.06,1.48,z);
      }
      box(0.14,1.1,0.12,blue,side*2.06,1.98,-3.15);
      box(0.14,1.1,0.12,blue,side*2.06,1.98,3.15);
    }
    // Left-side entrance door with an outward-swinging hinge.
    this.sideDoor = new THREE.Group();
    this.sideDoor.position.set(-2.02,0.82,-0.78);
    const doorLeaf = box(0.13,2.02,1.52,blue,0,1.01,0.76,this.sideDoor);
    box(0.05,1.78,1.30,cream,-0.075,1.01,0.76,this.sideDoor);
    box(0.07,0.16,0.07,metal,-0.12,1.02,1.28,this.sideDoor);
    doorLeaf.castShadow = true;
    this.root.add(this.sideDoor);

    // Rear wall and front bulkhead, leaving a clear central aisle.
    box(3.9,2.35,0.16,tan,0,1.72,-6.55);
    box(0.12,2.3,0.15,cream,-1.95,1.7,5.65);
    box(0.12,2.3,0.15,cream,1.95,1.7,5.65);
    // Side lower panels / wheel arches.
    for(const side of [-1,1]){
      box(0.12,0.62,13.0,tan,side*2.04,0.86,0);
      for(const z of [-4.2,4.1]){
        const arch=new THREE.Mesh(new THREE.TorusGeometry(0.92,0.13,8,24,Math.PI),dark);
        arch.position.set(side*2.08,0.74,z);arch.rotation.z=Math.PI;this.root.add(arch);
      }
    }

    // Living area floor and aisle.
    box(3.82,0.12,10.8,wood,0,0.78,-0.25);
    // Rear four bunks: two stacked on each side, with ladders and safety rails.
    for(const side of [-1,1]){
      for(const level of [1.35,2.35]){
        box(1.48,0.18,2.25,wood,side*1.12,level,-4.65);
        box(1.38,0.16,2.12,cushion,side*1.12,level+0.16,-4.65);
        box(1.42,0.08,0.12,white,side*1.12,level+0.35,-3.55);
        box(1.5,0.08,2.25,metal,side*1.12,level+0.5,-4.65);
      }
    }
    for(const x of [-0.35,0.35]){
      box(0.07,1.9,0.07,metal,x,1.6,-3.15);
      for(const y of [0.8,1.15,1.5,1.85,2.2])box(0.78,0.06,0.06,metal,0,y,-3.15);
    }

    // Compact bathroom at rear-left: shower tray, toilet and tiny sink.
    box(1.55,0.12,1.75,white,-1.12,0.86,-1.65);
    box(1.45,1.65,0.08,cream,-1.12,1.65,-2.48);
    cylinder(0.31,0.28,white,-1.18,1.02,-1.78);
    const toiletSeat=new THREE.Mesh(new THREE.TorusGeometry(0.25,0.045,8,18),white);
    toiletSeat.rotation.x=Math.PI/2;toiletSeat.position.set(-1.18,1.18,-1.78);this.root.add(toiletSeat);
    box(0.58,0.12,0.46,white,-1.52,1.15,-0.72);
    box(0.48,0.38,0.4,cream,-1.52,0.91,-0.72);
    cylinder(0.035,0.22,metal,-1.52,1.31,-0.72);

    // Kitchen opposite bathroom: counter, sink, faucet, cupboards, fridge and portable appliances.
    box(0.82,0.16,3.05,wood,1.48,1.42,0.72);
    box(0.78,0.72,2.95,cream,1.48,1.02,0.72);
    box(0.5,0.06,0.68,metal,1.42,1.54,0.05);
    box(0.09,0.32,0.09,metal,1.42,1.72,-0.24);
    box(0.48,0.42,0.46,dark,1.48,1.82,1.2); // compact oven
    box(0.45,0.12,0.42,metal,1.48,2.1,1.2);
    box(0.7,1.4,0.72,white,1.48,1.55,2.45); // fridge
    box(0.04,0.52,0.04,metal,1.22,1.55,2.45);
    for(const z of [-0.1,0.8,1.7])box(0.78,0.42,0.12,blue,1.48,2.55,z);

    // Four-seat dinette and large table.
    for(const x of [-1.12,1.12]){
      box(0.72,0.55,0.9,cushion,x,1.08,1.05);
      box(0.72,0.55,0.9,cushion,x,1.08,3.05);
      box(0.72,0.9,0.16,blue,x,1.45,0.62);
      box(0.72,0.9,0.16,blue,x,1.45,3.48);
    }
    box(1.65,0.12,1.65,wood,0,1.55,2.05);
    for(const x of [-0.62,0.62])for(const z of [1.43,2.67])box(0.08,0.72,0.08,metal,x,1.13,z);

    // Two-person cockpit, separate seats, dashboard and steering controls.
    box(3.75,0.34,0.95,dark,0,1.75,6.15);
    for(const x of [-0.95,0.95]){
      box(0.9,0.22,0.9,blue,x,1.1,5.28);
      box(0.9,1.0,0.2,blue,x,1.62,4.85);
      box(0.12,0.65,0.12,metal,x-0.28,0.55,5.2);
      box(0.12,0.65,0.12,metal,x+0.28,0.55,5.2);
    }
    this.steeringWheel=new THREE.Group();
    this.steeringWheel.position.set(0.95,2.02,5.78);
    this.steeringWheel.rotation.x=Math.PI/2-0.4;
    this.steeringWheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.34,0.055,12,28),dark));
    this.root.add(this.steeringWheel);
    // Mirrors, awning, rooftop AC and exterior trim.
    for(const side of [-1,1]){
      box(0.15,0.12,0.95,blue,side*2.18,2.45,7.0);
      box(0.12,0.55,0.12,dark,side*2.18,2.55,7.0);
      box(0.9,0.08,3.4,blue,side*2.35,3.0,0.5);
    }
    box(1.4,0.42,1.15,white,0,3.48,-1.0);
    box(3.8,0.08,0.18,orange,0,2.55,0);
    // Rear ladder.
    for(const x of [-0.7,0.7])box(0.08,2.1,0.08,metal,x,1.75,-6.72);
    for(const y of [0.9,1.35,1.8,2.25])box(1.4,0.06,0.06,metal,0,y,-6.72);

    // Coach-built exterior details: wraparound front fascia, grille, lamps and trim.
    box(3.72,0.42,0.22,cream,0,1.02,8.42);
    box(1.48,0.58,0.12,dark,0,1.28,8.56);
    for(let i=0;i<5;i++)box(1.28,0.035,0.035,metal,0,1.08+i*0.10,8.64);
    box(0.72,0.24,0.16,orange,-1.48,1.28,8.53);
    box(0.72,0.24,0.16,orange,1.48,1.28,8.53);
    for(const x of [-1.48,1.48]){
      const lamp= new THREE.Mesh(new THREE.BoxGeometry(0.48,0.28,0.13),white);
      lamp.position.set(x,1.78,8.53);this.root.add(lamp);
      const indicator=new THREE.Mesh(new THREE.BoxGeometry(0.16,0.12,0.14),orange);
      indicator.position.set(x*1.18,1.72,8.54);this.root.add(indicator);
    }
    // Raised roof cap, skylights, solar panel and roof ventilation.
    box(2.65,0.045,2.6,dark,0,3.31,-3.75);
    box(2.45,0.055,2.38,blue,0,3.36,-3.75);
    for(let i=0;i<5;i++)box(2.3,0.018,0.025,metal,0,3.40,-4.72+i*0.48);
    box(0.92,0.12,1.05,metal,-1.15,3.43,1.1);
    box(0.82,0.08,0.9,white,-1.15,3.52,1.1);
    // Side coach graphics, luggage bay seams, handles and amber marker lights.
    for(const side of [-1,1]){
      box(0.035,0.11,10.8,orange,side*2.12,1.18,0);
      box(0.035,0.055,10.6,blue,side*2.13,1.34,0);
      for(const z of [-5.6,-3.7,-1.8,0.1,2.0,3.9,5.8]){
        box(0.035,0.52,0.035,dark,side*2.12,0.95,z);
        box(0.05,0.14,0.3,orange,side*2.13,1.75,z);
      }
      box(0.12,0.08,0.7,metal,side*2.25,2.82,6.9);
      box(0.12,0.08,0.7,metal,side*2.25,2.82,-6.2);
    }
    // Rear bumper, tail lamps and spare-wheel mount.
    box(3.75,0.32,0.3,dark,0,0.72,-6.86);
    for(const x of [-1.48,1.48]){
      box(0.42,0.72,0.14,orange,x,1.65,-6.72);
      box(0.28,0.28,0.16,dark,x,1.7,-6.82);
    }
    // Warm cabin finish: ceiling ribs, overhead lockers, cushions and soft lighting.
    for(const z of [-2.9,-1.1,0.9,3.9])box(3.55,0.07,0.09,wood,0,2.88,z);
    for(const side of [-1,1]){
      box(0.58,0.46,2.55,wood,side*1.55,2.55,-0.95);
      box(0.62,0.055,2.58,tan,side*1.55,2.31,-0.95);
      for(const z of [-1.8,-0.8,0.2]){
        box(0.025,0.025,0.18,metal,side*1.88,2.52,z);
      }
    }
    // Kitchen backsplash, cabinet fronts, oven glass and small cabin fixtures.
    box(0.08,0.55,2.75,tan,1.91,1.92,0.72);
    for(const z of [-0.25,0.65,1.55]){
      box(0.045,0.62,0.78,wood,1.91,1.0,z);
      box(0.055,0.06,0.12,metal,1.96,1.15,z);
    }
    box(0.055,0.32,0.36,glass,1.76,1.82,1.2);
    box(0.05,0.05,0.28,metal,1.8,2.03,1.2);
    // Dinette pillows and bed headboards make the living space feel occupied.
    for(const x of [-1.12,1.12]){
      for(const z of [1.05,3.05])box(0.52,0.16,0.38,white,x,1.39,z-0.28);
      for(const level of [1.35,2.35])box(1.38,0.12,0.28,tan,x,level+0.34,-5.72);
    }
    // Cockpit trim, instrument panel and passenger-side glove box.
    box(3.35,0.16,0.42,wood,0,1.98,6.58);
    box(0.78,0.18,0.08,blue,0.15,2.12,6.77);
    for(const x of [-0.7,-0.35,0.35,0.7]){
      const dial=new THREE.Mesh(new THREE.CylinderGeometry(0.075,0.075,0.035,16),metal);
      dial.rotation.x=Math.PI/2;dial.position.set(x,2.12,6.78);this.root.add(dial);
    }

    // Six large wheels for a heavy motorhome.
    const wheelGeo=new THREE.CylinderGeometry(0.82,0.82,0.55,28);wheelGeo.rotateZ(Math.PI/2);
    const rimGeo=new THREE.CylinderGeometry(0.47,0.47,0.57,20);rimGeo.rotateZ(Math.PI/2);
    for(const [x,z,front] of [[-2.0,5.35,true],[2.0,5.35,true],[-2.0,-3.8,false],[2.0,-3.8,false],[-2.0,-5.05,false],[2.0,-5.05,false]] as const){
      const pivot=new THREE.Group();pivot.position.set(x,0.82,z);
      const wheel=new THREE.Mesh(wheelGeo,tire);wheel.castShadow=true;
      const hub=new THREE.Mesh(rimGeo,rim);wheel.add(hub);pivot.add(wheel);this.root.add(pivot);
      this.wheels.push(wheel);this.steerWheels.push(pivot);
    }
    this.root.traverse(o=>{if(o instanceof THREE.Mesh)o.receiveShadow=true;});
  }

  toggleSideDoor(){
    this.doorOpen = !this.doorOpen;
    this.sideDoor.rotation.y = this.doorOpen ? -1.18 : 0;
    return this.doorOpen;
  }

  getSideDoorWorldPosition(){
    return new THREE.Vector3(-2.1,1.1,0).applyMatrix4(this.root.matrixWorld);
  }

  animate(speed:number,steerAngle:number,dt:number){
    for(const wheel of this.wheels)wheel.rotation.x+=speed*dt*1.45;
    for(const pivot of this.steerWheels)pivot.rotation.y=steerAngle*0.8;
    this.steeringWheel.rotation.z=-steerAngle*1.5;
  }
}