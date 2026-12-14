(function(){
  var dlg=document.getElementById('lightbox');
  if(!dlg||typeof dlg.showModal!=='function')return;
  var big=document.getElementById('lightbox-img');
  var links=[].slice.call(document.querySelectorAll('[data-lightbox]'));
  var i=0,opener=null;
  function show(n){
    i=(n+links.length)%links.length;
    var a=links[i],t=a.querySelector('img');
    big.src=a.getAttribute('href');
    big.alt=t?t.alt:'';
  }
  links.forEach(function(a,n){
    a.addEventListener('click',function(e){
      e.preventDefault();opener=a;show(n);dlg.showModal();
    });
  });
  dlg.querySelector('[data-prev]').addEventListener('click',function(){show(i-1)});
  dlg.querySelector('[data-next]').addEventListener('click',function(){show(i+1)});
  dlg.addEventListener('keydown',function(e){
    if(e.key==='ArrowLeft'){show(i-1)}else if(e.key==='ArrowRight'){show(i+1)}
  });
  dlg.addEventListener('click',function(e){if(e.target===dlg)dlg.close()});
  dlg.addEventListener('close',function(){big.removeAttribute('src');if(opener)opener.focus()});
})();
