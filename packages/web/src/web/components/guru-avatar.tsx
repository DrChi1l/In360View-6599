/** Guru's own mark: a friendly indigo conversation glyph with a little gold spark. */
export function GuruAvatar({className=""}:{className?:string}){
 return <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false" className={className} fill="none">
  <rect x="1" y="1" width="46" height="46" rx="16" fill="#33227D"/>
  <path d="M12 23a12 12 0 0 1 24 0v2a11 11 0 0 1-11 11h-3l-7 4 1-6a11 11 0 0 1-4-9z" fill="#F9F8FF"/>
  <circle cx="20" cy="23" r="1.9" fill="#33227D"/><circle cx="28" cy="23" r="1.9" fill="#33227D"/>
  <path d="M20.5 28q3.5 3 7 0" stroke="#33227D" strokeWidth="1.7" strokeLinecap="round"/>
  <path d="M36 5c.8 4.6 2.4 6.2 7 7-4.6.8-6.2 2.4-7 7-.8-4.6-2.4-6.2-7-7 4.6-.8 6.2-2.4 7-7Z" fill="#EBD39F" stroke="#33227D" strokeWidth="1.3" strokeLinejoin="round"/>
 </svg>;
}
