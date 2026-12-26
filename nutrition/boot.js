// Example data (More > Example data): an invented kitchen that lives in memory only. It is loaded only while it is switched on.
(function(){'use strict';
const on=()=>{try{return !window.HOST&&localStorage.getItem('kogsnutrition-example')==='on'}catch{return false}};
if(!on())return App.start();
const s=document.createElement('script');s.src='example.js';
s.onload=()=>{Store.example(window.EXAMPLE);App.start()};
s.onerror=()=>{localStorage.removeItem('kogsnutrition-example');App.start()};
document.head.append(s);
})();
