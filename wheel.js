'use strict';
window.ColorWheel=(()=>{
  let canvas,ctx,marker={h:0,s:0,v:1},cb,baseCanvas,baseContext,baseValue=-1,active=null;
  function clamp(x){return Math.max(0,Math.min(1,x))}
  function hsv(h,s,v){const k=n=>(n+h*6)%6,f=n=>v-v*s*Math.max(0,Math.min(k(n),4-k(n),1));return [f(5),f(3),f(1)].map(n=>Math.round(n*255))}
  function hex(h,s,v){return '#'+hsv(h,s,v).map(x=>x.toString(16).padStart(2,'0')).join('')}
  function fromHex(c){let [r,g,b]=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255),max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min,h=0;if(d){h=max===r?((g-b)/d+6)%6:max===g?(b-r)/d+2:(r-g)/d+4;h/=6}return {h,s:max?d/max:0,v:max}}
  function draw(){if(!ctx)return;let w=canvas.width,center=w/2,rad=center-9;
    if(baseValue!==marker.v){let im=baseContext.createImageData(w,w);for(let y=0;y<w;y++)for(let x=0;x<w;x++){let dx=x-center,dy=y-center,d=Math.hypot(dx,dy);if(d>rad)continue;let angle=(Math.atan2(dy,dx)/(Math.PI*2)+1)%1,[r,g,b]=hsv(angle,d/rad,marker.v),i=(y*w+x)*4;im.data[i]=r;im.data[i+1]=g;im.data[i+2]=b;im.data[i+3]=255}baseContext.putImageData(im,0,0);baseValue=marker.v}
    ctx.clearRect(0,0,w,w);ctx.drawImage(baseCanvas,0,0);let a=marker.h*Math.PI*2,r=marker.s*rad;ctx.beginPath();ctx.arc(center+Math.cos(a)*r,center+Math.sin(a)*r,7,0,Math.PI*2);ctx.strokeStyle='#fff';ctx.lineWidth=3;ctx.stroke();ctx.beginPath();ctx.arc(center+Math.cos(a)*r,center+Math.sin(a)*r,9,0,Math.PI*2);ctx.strokeStyle='#261c34';ctx.lineWidth=1.5;ctx.stroke();document.getElementById('brightness').value=Math.round(marker.v*100);document.getElementById('brightnessVal').textContent=Math.round(marker.v*100)+'%';
  }
  function choose(e){const rect=canvas.getBoundingClientRect(),x=(e.clientX-rect.left)*canvas.width/rect.width-canvas.width/2,y=(e.clientY-rect.top)*canvas.height/rect.height-canvas.height/2;marker.h=(Math.atan2(y,x)/(Math.PI*2)+1)%1;marker.s=clamp(Math.hypot(x,y)/(canvas.width/2-9));draw();cb(hex(marker.h,marker.s,marker.v))}
  function init({onColor,initial}){canvas=document.getElementById('colorWheel');ctx=canvas.getContext('2d');baseCanvas=document.createElement('canvas');baseCanvas.width=canvas.width;baseCanvas.height=canvas.height;baseContext=baseCanvas.getContext('2d');cb=onColor;marker=fromHex(initial);draw();canvas.addEventListener('pointerdown',e=>{e.preventDefault();active=e.pointerId;canvas.setPointerCapture(e.pointerId);choose(e)});canvas.addEventListener('pointermove',e=>{if(e.pointerId===active)choose(e)});for(let name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,e=>{if(e.pointerId===active)active=null});document.getElementById('brightness').oninput=e=>{marker.v=+e.target.value/100;draw();cb(hex(marker.h,marker.s,marker.v))}}
  return {init,setHex(c){if(!ctx)return;marker=fromHex(c);draw()},hsv,fromHex};
})();
