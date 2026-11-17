export type Account = {id:string;name:string;email:string;role:'CLIENT'|'STAFF'};
export type Review = {id:string;clientId:string;client:{name:string;email:string};status:'PENDING'|'APPROVED'|'CHANGES_NEEDED';note:string|null;createdAt:string;details:{legalName:string;dob:string;address:string;documentType:string;expires:string}};
export type Artist = {id:string;name:string;specialty:string;bio:string};
export type Appointment = {id:string;clientId:string;artist:Artist;client:{name:string};startsAt:string;endsAt:string;service:string;idea:string;bodyRegion:string;sizeInches:number;status:string;quoteCents:number|null;uploads:{id:string;mimeType:string}[];serviceRecord:{id:string;retainUntil:string;legalHold:boolean}|null};
export type Workspace = {user:Account;artists:Artist[];reviews:Review[];intakes:{id:string;client:{name:string};signedAt:string;details:{phone:string;health:string;signature:string}}[];appointments:Appointment[];waiverText:string;waiverVersion:string;storageReady:boolean};
export type Message = {id:string;text:string;sentAt:string;sender:{name:string;role:string}};
