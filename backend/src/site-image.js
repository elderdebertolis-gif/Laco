import sharp from 'sharp';

export const MAX_SITE_IMAGE_BYTES=20*1024*1024;
const MAX_PIXELS=64_000_000;
let processing=0;

// Keep image decoding bounded when several uploads arrive at once.
export async function compressSiteImage(buffer){
  if(processing>=2)throw Object.assign(new Error('Há outras fotos sendo processadas. Tente novamente em instantes.'),{httpStatus:503});
  processing++;
  try{
    return await sharp(buffer,{limitInputPixels:MAX_PIXELS,failOn:'error'})
      .rotate()
      .resize({width:3200,height:3200,fit:'inside',withoutEnlargement:true})
      .webp({quality:85,effort:4})
      .toBuffer();
  }catch{
    throw Object.assign(new Error('Não foi possível processar a foto. Envie uma imagem válida de até 64 megapixels.'),{httpStatus:400});
  }finally{processing--}
}
