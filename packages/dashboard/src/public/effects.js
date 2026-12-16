// Las coordenadas normalizadas mantienen el patrón al cambiar el tamaño de la tarjeta.
export function drawEffect(ctx, w, h, effect) {
  if (!['orbit', 'wave', 'stars'].includes(effect)) return;
  ctx.save();
  ctx.scale(w / 1024, h / 450);
  const glow = (x, y, radius, color) => {
    const gradient = ctx.createRadialGradient(x,y,0,x,y,radius);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, 'transparent');
    ctx.fillStyle = gradient;
    ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
  };
  glow(45, 60, 460, '#42dcff66');
  glow(980, 395, 440, '#ff63d688');
  ctx.strokeStyle = '#ffffff38';
  if (effect === 'orbit') {
    for (const [x,y] of [[-65,480],[1110,-10]]) {
      for (let r=180;r<490;r+=16) {
        ctx.beginPath();
        ctx.arc(x,y,r,0,Math.PI*2);
        ctx.stroke();
      }
    }
  }
  if (effect === 'wave') {
    for (let i=0;i<38;i++) {
      ctx.beginPath();
      ctx.moveTo(0,100+i*8);
      ctx.bezierCurveTo(360,600-i*4,680,-130+i*13,1024,255+i*5);
      ctx.stroke();
    }
  }
  for (let i=1;i<=(effect === 'stars' ? 148 : 22);i++) {
    const x = (i*457)%1024, y=(i*i*23+i*13)%449;
    const size = i%7 ? 1.6 : 5;
    ctx.fillStyle = i%3 ? '#ffffff99' : '#ffffff55';
    ctx.beginPath();
    ctx.moveTo(x-size,y);
    ctx.lineTo(x,y-size*1.5);
    ctx.lineTo(x+size,y);
    ctx.lineTo(x,y+size*1.5);
    ctx.fill();
  }
  ctx.restore();
}
