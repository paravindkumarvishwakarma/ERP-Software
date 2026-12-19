// Layered alpine lake illustration. Seeded details stay fixed during resizing.
function landscape(canvas){
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  const c=canvas.getContext('2d')
  const scale=Math.min(devicePixelRatio,2)
  canvas.width=w*scale
  canvas.height=h*scale
  let seed=465
  const rand=()=> (seed=seed*16807%2147483647)/2147483647
  const wide=w/h>1.35
  const zoom=Math.max(w/800,h/1000)
  c.scale(scale*zoom,scale*zoom)
  c.translate((w/zoom-800)/2,wide?h/zoom*.5-454:(h/zoom-1000)/2)
  function gradient(top,bottom,...colors){
    const g=c.createLinearGradient(0,top,0,bottom)
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v))
    return g
  }
  function rect(color,x,y,a,b){c.fillStyle=color;c.fillRect(x,y,a,b)}
  function poly(color,points){
    c.fillStyle=color
    c.beginPath()
    for(const [x,y] of points)c.lineTo(x,y)
    c.closePath()
    c.fill()
  }
  rect(gradient(0,570,'#837ff1','#b6adff','#edc5ea','#ffc5af','#ffe9b4'),0,0,800,1000)
  const sx=wide?592:463,sy=wide?411:362
  const glow=c.createRadialGradient(sx,sy,40,sx,sy,235)
  glow.addColorStop(0,'#ffefaca3')
  glow.addColorStop(1,'#ffdfb000')
  rect(glow,0,0,800,610)
  c.fillStyle='#fff9df'
  c.beginPath();c.arc(sx,sy,wide?32:69,0,Math.PI*2);c.fill()
  for(let i=0;i<34;i++){
    const x=rand()*1000-130,y=145+rand()*270,a=rand()*158+24
    poly('#fff3ec32',[[x,y],[x+a*.6,y-rand()*5],[x+a,y],[x+a*.3,y+1]])
  }
  for(const [x,y,a] of [[276,290,15],[321,269,11],[344,303,8],[239,322,7],[368,252,6]]){
    c.strokeStyle='#484180';c.lineWidth=1.9
    c.beginPath();c.moveTo(x-a,y-4);c.quadraticCurveTo(x-3,y-4,x,y+3);c.quadraticCurveTo(x+3,y-5,x+a,y-7);c.stroke()
  }
  function ridge(color,heights,base,rough){
    const pts=[[0,base]]
    function edge(x,y,X,Y,r){
      if(X-x<3){pts.push([x,y]);return}
      const m=(x+X)/2,n=(y+Y)/2+(rand()-.5)*r
      edge(x,y,m,n,r*.58)
      edge(m,n,X,Y,r*.58)
    }
    const dx=800/(heights.length-1)
    heights.slice(1).forEach((v,i)=>edge(i*dx,heights[i],(i+1)*dx,v,rough))
    poly(color,[...pts,[800,heights.at(-1)],[800,base]])
  }
  ridge('#dca6cd',[335,403,378,446,404,471,409,361,394],638,41)
  ridge(gradient(350,595,'#a38add','#f2b6cc'),[387,352,438,482,461,512,459,421,338],637,36)
  ridge(gradient(380,600,'#7875d1','#c59cdb'),[379,444,478,492,541,524,489,447,431],637,24)
  ridge(gradient(440,640,'#615ec6','#a28ada'),[450,477,543,556,573,578,549,505,475],640,21)
  const lake=gradient(602,1000,'#ffd3c2','#b7a1f3','#777de2','#403da3')
  rect(lake,0,602,800,398)
  for(let i=0;i<1500;i++){
    const t=rand(),y=602+t*398
    rect(rand()<.5?'#ffefe633':'#534eaf28',rand()*800,y,rand()*65+1,rand()*1.6)
    if(i<380)rect('#fff2ce80',sx+(rand()-.5)*(65+t*170),y,rand()*36,rand()*2)
  }
  function pine(x,y,size,color){
    rect(color,x-size*.014,y-size*.9,size*.028,size*.9)
    for(let j=1;j<=12;j++){
      const a=size*j/78,b=y-size+size*j/14
      poly(color,[[x,b-size*.16],[x-a*(.7+rand()*.55),b],[x,b-a*.27],[x+a*(.8+rand()*.46),b+rand()*a*.3]])
    }
  }
  function shore(right,width,base,rise,size,color){
    c.save()
    if(right){c.translate(800,0);c.scale(-1,1)}
    const pts=[[0,base]]
    for(let x=0;x<width;x+=2){
      const t=1-x/width,y=base-rise*t*(.91+.12*Math.sin(x/55))-(1+rand()*6)*t
      pts.push([x,y])
      pine(x,y+2,size*(.06+t)*(.22+rand()*.86),color)
    }
    poly(color,[...pts,[width,base]])
    for(let i=0;i<160;i++){
      const d=rand()
      rect(color+'55',0,base+d*size,width*(1-d)*rand(),rand()*2)
    }
    c.restore()
  }
  shore(false,355,626,95,33,'#5756b4')
  shore(true,403,650,115,42,'#5551ae')
  shore(false,251,701,104,70,'#393d97')
  shore(true,209,746,142,77,'#333689')
  // Sailboat and its reflection
  c.save();c.translate(443,746)
  poly('#302e72',[[-35,-6],[33,-6],[22,2],[-24,2]])
  rect('#41357e',2,-86,2,82)
  poly('#fff8e3',[[0,-82],[0,-11],[-30,-11]])
  poly('#ffdcc9',[[7,-66],[29,-11],[7,-11]])
  for(let j=0;j<34;j++)rect('#ffe7d974',rand()*20-16,5+j*1.6,rand()*20,1.4)
  c.restore()
  shore(false,181,880,130,98,'#282d78')
  shore(true,230,932,122,139,'#242563')
  for(const side of [0,1]){
    const col=side?'#18194e':'#1b205e'
    for(let i=0;i<58;i++){
      const t=rand()
      pine(side?800-t*310:t*348,1040,45+(1-t)*(70+rand()*245),col)
    }
    poly(col,[[side?800:0,866],[side?460:380,1000],[side?800:0,1000]])
  }
  const pixels=c.getImageData(0,0,canvas.width,canvas.height)
  for(let i=0;i<pixels.data.length;i+=4){
    const noise=(rand()-.5)*10
    for(let j=0;j<3;j++)pixels.data[i+j]+=noise
  }
  c.putImageData(pixels,0,0)
}
const observer=new ResizeObserver(entries=>entries.forEach(e=>landscape(e.target)))
document.querySelectorAll('canvas').forEach(el=>observer.observe(el))
