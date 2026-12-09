import * as THREE from 'three';

/** Stylized road-trip passenger avatar with a readable silhouette and simple walk motion. */
export class Player {
  root = new THREE.Group();
  position = new THREE.Vector3();
  velocity = new THREE.Vector3();
  private verticalSpeed = 0;
  private grounded = true;
  private body = new THREE.Group();
  private legs: THREE.Group[] = [];
  private arms: THREE.Group[] = [];
  private walkClock = 0;
  private facingYaw = 0;

  constructor() {
    const shirt = new THREE.MeshStandardMaterial({color:0x2d78a8,roughness:0.88});
    const pants = new THREE.MeshStandardMaterial({color:0x35445a,roughness:0.92});
    const skin = new THREE.MeshStandardMaterial({color:0xd9a77f,roughness:0.9});
    const hair = new THREE.MeshStandardMaterial({color:0x49372d,roughness:1});
    const shoes = new THREE.MeshStandardMaterial({color:0x252b31,roughness:0.9});
    const add=(geo:THREE.BufferGeometry,mat:THREE.Material,x:number,y:number,z:number,parent:THREE.Object3D=this.body)=>{
      const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m;
    };
    add(new THREE.CapsuleGeometry(0.34,0.66,5,10),shirt,0,1.12,0);
    add(new THREE.SphereGeometry(0.27,16,12),skin,0,1.83,0);
    add(new THREE.SphereGeometry(0.275,14,10),hair,0,2.0,-0.045);
    add(new THREE.BoxGeometry(0.42,0.12,0.32),hair,0,2.05,-0.02);
    const legGeo=new THREE.CapsuleGeometry(0.14,0.48,4,8);
    const armGeo=new THREE.CapsuleGeometry(0.12,0.48,4,8);
    for(const side of [-1,1]){
      const leg=new THREE.Group();leg.position.set(side*0.18,0.72,0);
      add(legGeo,pants,0,-0.22,0,leg);add(new THREE.BoxGeometry(0.25,0.13,0.38),shoes,0,-0.53,0.08,leg);
      this.body.add(leg);this.legs.push(leg);
      const arm=new THREE.Group();arm.position.set(side*0.42,1.48,0);
      add(armGeo,shirt,0,-0.25,0,arm);add(new THREE.SphereGeometry(0.12,10,8),skin,0,-0.53,0,arm);
      this.body.add(arm);this.arms.push(arm);
    }
    this.root.add(this.body);this.root.visible=false;
  }

  setSitting(sitting:boolean){
    this.body.position.y = sitting ? -0.34 : 0;
    this.legs[0].rotation.x = sitting ? -Math.PI / 2 : 0;
    this.legs[1].rotation.x = sitting ? -Math.PI / 2 : 0;
    this.arms[0].rotation.x = sitting ? -0.55 : 0;
    this.arms[1].rotation.x = sitting ? -0.55 : 0;
  }

  teleport(position:THREE.Vector3){
    this.position.copy(position);this.velocity.set(0,0,0);this.verticalSpeed=0;this.grounded=true;this.facingYaw=this.root.rotation.y;this.sync();
  }

  update(dt:number,forwardInput:number,strafeInput:number,jump:boolean,yaw:number,groundHeightAt:(x:number,z:number)=>number,sprinting=false){
    const forward=new THREE.Vector3(Math.sin(yaw),0,Math.cos(yaw));
    const right=new THREE.Vector3(forward.z,0,-forward.x);
    const wish=forward.multiplyScalar(forwardInput).addScaledVector(right,strafeInput);
    if(wish.lengthSq()>1)wish.normalize();
    const movingInput=wish.lengthSq()>0.001;
    const target=wish.multiplyScalar(sprinting ? 8.2 : 6.0);
    const response=movingInput ? 13 : 9;
    this.velocity.x+=(target.x-this.velocity.x)*Math.min(response*dt,1);
    this.velocity.z+=(target.z-this.velocity.z)*Math.min(response*dt,1);
    if(jump&&this.grounded){this.verticalSpeed=7.2;this.grounded=false;}
    this.verticalSpeed-=19*dt;
    this.position.x+=this.velocity.x*dt;this.position.z+=this.velocity.z*dt;this.position.y+=this.verticalSpeed*dt;
    const ground=groundHeightAt(this.position.x,this.position.z);
    if(this.position.y<=ground){this.position.y=ground;this.verticalSpeed=0;this.grounded=true;}
    if(movingInput){
      const desiredYaw=Math.atan2(this.velocity.x,this.velocity.z);
      const delta=Math.atan2(Math.sin(desiredYaw-this.facingYaw),Math.cos(desiredYaw-this.facingYaw));
      this.facingYaw+=delta*Math.min(12*dt,1);
    }
    this.root.rotation.y=this.facingYaw;
    const moving=Math.hypot(this.velocity.x,this.velocity.z)>0.5;
    if(moving)this.walkClock+=dt*10;
    this.legs[0].rotation.x=moving?Math.sin(this.walkClock)*0.55:0;
    this.legs[1].rotation.x=moving?Math.sin(this.walkClock+Math.PI)*0.55:0;
    this.arms[0].rotation.x=moving?Math.sin(this.walkClock+Math.PI)*0.35:0;
    this.arms[1].rotation.x=moving?Math.sin(this.walkClock)*0.35:0;
    this.sync();
  }

  private sync(){this.root.position.copy(this.position);}
}