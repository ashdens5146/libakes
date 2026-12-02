'use client';
export default function ErrorPage({reset}:{reset:()=>void}){return <main className="container" style={{paddingBlock:100}}><h1>Something needs another try.</h1><p>We couldn’t load this page. Please try again.</p><button className="button" onClick={reset}>Try again</button></main>}
