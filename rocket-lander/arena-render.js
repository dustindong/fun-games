/* Render in device pixels; game physics stay in fixed world coordinates. */
(function(){
 function dimensions(width,height,dpr){
  if(!(width>0&&height>0))return null;
  const ratio=Math.min(Math.max(1,dpr||1),Math.sqrt(8000000/(width*height)));
  return {width:Math.max(1,Math.round(width*ratio)),height:Math.max(1,Math.round(height*ratio))};
 }
 function create(canvas,W,H,FLOOR){
  const ctx=canvas.getContext("2d"),background=document.createElement("canvas"),bg=background.getContext("2d");
  let dirty=true,lastDpr=0;
  const invalidate=()=>{dirty=true};
  if(typeof ResizeObserver!=="undefined")new ResizeObserver(invalidate).observe(canvas);
  window.addEventListener("resize",invalidate);
  document.addEventListener("fullscreenchange",invalidate);
  function prepare(){
   const dpr=window.devicePixelRatio||1;
   if(dirty||lastDpr!==dpr){
    const rect=canvas.getBoundingClientRect(),size=dimensions(rect.width,rect.height,dpr);
    if(!size)return false;
    dirty=false;lastDpr=dpr;
    if(canvas.width!==size.width||canvas.height!==size.height){canvas.width=size.width;canvas.height=size.height}
   }
   const sx=canvas.width/W,sy=canvas.height/H;
   if(background.width!==canvas.width||background.height!==canvas.height||!background.ready){
    background.width=canvas.width;background.height=canvas.height;
    bg.setTransform(sx,0,0,sy,0,0);
    const gradient=bg.createLinearGradient(0,0,0,H);
    gradient.addColorStop(0,"#0b142a");gradient.addColorStop(1,"#233a54");
    bg.fillStyle=gradient;bg.fillRect(0,0,W,H);
    bg.strokeStyle="#b3c2ce12";bg.lineWidth=1;
    bg.beginPath();for(let x=0;x<=W;x+=48){bg.moveTo(x,0);bg.lineTo(x,FLOOR)}
    for(let y=0;y<FLOOR;y+=48){bg.moveTo(0,y);bg.lineTo(W,y)}bg.stroke();
    bg.fillStyle="#34495e";bg.fillRect(0,FLOOR,W,H-FLOOR);
    bg.fillStyle="#8faac3";bg.fillRect(0,FLOOR,W,1);background.ready=true;
   }
   // Copy cached background pixel-for-pixel, then draw vectors at the native scale.
   ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.drawImage(background,0,0);
   ctx.setTransform(sx,0,0,sy,0,0);return true;
  }
  return {prepare,ctx};
 }
 window.RocketRender={create,dimensions};
})();