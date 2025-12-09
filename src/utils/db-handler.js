import artwork_database_raw from "../data/artwork-database--latest.json";
import artist_database_raw from "../data/artist-database--latest.json";
import image_database_raw from "../data/image-database--latest.json";

import { slugify } from "../utils/basic-javascript.js";

let artwork_db = JSON.parse(JSON.stringify( artwork_database_raw ));
let artist_db = JSON.parse(JSON.stringify( artist_database_raw ));
let image_db = JSON.parse(JSON.stringify( image_database_raw ));



/* TROPY FUNCTIONS */
image_db = image_db["@graph"];

function get_artwork_images( instanceID ) {
  return image_db.filter( item => {
    return item["InstanceID"] == instanceID;
  });
}

/* OLD FUNCTION */
/* > when everything had a tagged "cover" image */
/* > but now we have a fallback incase their isn't a tagged one */
/*
function get_artwork_cover( instanceID ) {
  return get_artwork_images( instanceID ).find( item => {
    return item.tag.includes("Cover");
  })
}
*/

function get_artwork_cover( instanceID ) {
  let images = get_artwork_images( instanceID )

  let cover_image = images.find( item => {
    return item.tag.includes("Cover");
  });
  let cutout_image = images.find( item => {
    return item.tag.includes("Cutout");
  });

  // fallback incase no tagged image
  // > first fallback = cutout
  if ( cover_image == undefined ) {
    cover_image = cutout_image; 
  }
  // > second fallback = first image
  if ( cover_image == undefined ) {
    cover_image = images[0]; 
  }

  return cover_image;
}



/* SERALIZE GLOBAL DB */
let global_db;

// start with a fresh copy of the artwork db
global_db = JSON.parse(JSON.stringify( artwork_db ));

// attach images to artwork
global_db.forEach( item => {
  item["Cover"] = get_artwork_cover( item["ID"] );
  item["Images"] = get_artwork_images( item["ID"] );
});



/* EXPORT FUNCTIONS */

export function get_image_path( filename ) {
  return `/src/media/artwork/${ filename }`;
}

export function get_all_artwork() {
  return global_db;
};

export function get_all_artist() {
  return artist_db;
};

export function get_all_images() {
  return image_db;
};

export function get_all_data() {
  return global_db;
}
