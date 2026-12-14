// Root-relative lookups use the same immutable graph on CDNs and Node.
// Local rehearsals and unit tests also run without the packaging step.
declare const __PUBLIC_GAME__:boolean
export const publicBuild=typeof __PUBLIC_GAME__!=='undefined'&&__PUBLIC_GAME__
const paths:Readonly<Record<string,string>>=publicBuild&&typeof document!=='undefined'?
  JSON.parse(document.documentElement.dataset.assets??'{}'):{}
export const asset=(source:string)=>paths[source]??source
