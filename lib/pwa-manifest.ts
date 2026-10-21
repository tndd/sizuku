import type {MetadataRoute} from 'next';
export default function manifest():MetadataRoute.Manifest {
 return {id:'/',name:'しずく',short_name:'しずく',description:'日々の体調を、ひとことずつ。',lang:'ja',start_url:'/',scope:'/',display:'standalone',background_color:'#ffffff',theme_color:'#f8faf7',icons:[
  {src:'/icons/icon-192.png?v=5',sizes:'192x192',type:'image/png',purpose:'any'},
  {src:'/icons/icon-512.png?v=5',sizes:'512x512',type:'image/png',purpose:'any'},
  {src:'/icons/maskable-512.png?v=5',sizes:'512x512',type:'image/png',purpose:'maskable'},
 ]};
}
