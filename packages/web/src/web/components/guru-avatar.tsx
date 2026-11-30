/** Guru's approved astronaut mascot, used throughout the existing chat UI. */
export function GuruAvatar({className=""}:{className?:string}){
 return <img src="/images/guru-avatar.webp" alt="" aria-hidden="true" width={112} height={112} draggable={false} className={"rounded-full object-cover "+className}/>;
}
