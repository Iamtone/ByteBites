import 'dotenv/config';
import {db} from '../lib/db';
const artists=[
 {id:'jules',name:'Jules Rivera',specialty:'Fine line & botanical',bio:'Thoughtful botanical pieces with delicate linework.'},
 {id:'morgan',name:'Morgan Lee',specialty:'Illustrative & blackwork',bio:'Custom illustrations with bold contrast and careful detail.'},
 {id:'alex',name:'Alex Brooks',specialty:'Traditional & color',bio:'Classic shapes and warm, lasting color.'}
];
try{for(const artist of artists)await db.artist.upsert({where:{id:artist.id},create:artist,update:{}});console.log('Three sample artist profiles are available. Replace with the studio’s verified profiles.');}finally{await db.$disconnect();}
