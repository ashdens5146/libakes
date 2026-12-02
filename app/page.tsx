'use client';
import Link from 'next/link';
import { useState } from 'react';
import { ArrowRight, Plus } from 'lucide-react';
import type { Product } from '@/lib/types';
import { Storefront, useShop, Notice } from '@/components/storefront/shop';
import { money, weight } from '@/components/storefront/cart';
import styles from '@/components/storefront/storefront.module.css';
function ProductCard({ product }: {
    product: Product;
}) {
    const { add } = useShop();
    const [variantId, setVariantId] = useState(product.variants[0]?.id || '');
    const [added, setAdded] = useState(false);
    const variant = product.variants.find((item) => item.id === variantId);
    return <article className={styles.product}><div className={styles.productImage}><img src={product.imageUrl} alt={product.name} loading="lazy"/></div><div className={styles.productContent}><h3>{product.name}</h3><p className={styles.productDescription}>{product.description}</p><fieldset className={styles.weightField}><legend>Weight</legend><div className={styles.weights}>{product.variants.map((item) => <button type="button" key={item.id} aria-pressed={variantId === item.id} onClick={() => { setVariantId(item.id); setAdded(false); }}>{weight(item.weightGrams)}</button>)}</div></fieldset><div className={styles.productPrice}>{variant?.pricePaise != null ? money(variant.pricePaise) : 'Prices coming soon'}</div><button className={styles.cta} type="button" disabled={variant?.pricePaise == null || variant?.isAvailable === false || !product.active} onClick={() => { if (variant) {
        add({ variantId: variant.id, quantity: 1 });
        setAdded(true);
    } }}>{variant?.pricePaise == null ? 'Order (coming soon)' : variant?.isAvailable === false ? 'Currently unavailable' : added ? 'Add another' : 'Add to bag'}{variant?.pricePaise != null ? <Plus size={15} aria-hidden="true"/> : null}</button><p className={styles.added} role="status">{added ? <>{weight(variant?.weightGrams || 250)} added. <Link href="/checkout">View your bag</Link></> : null}</p></div></article>;
}
function Home() {
    const { products, loading, error } = useShop();
    return <><section className={styles.hero}><div className={styles.heroText}><h1>A little joy,<br />baked by Linet.</h1><p>Rum plum cakes and chocolate brownies,<br className={styles.desktopBreak}/> made for your December moments.</p><a className={styles.cta} href="#collection">Explore the bakes <ArrowRight size={21} aria-hidden="true"/></a></div><div className={styles.heroImage}><img src="/images/plum-cake.jpg" alt="Homemade rum plum cake with fruit and a freshly cut slice" fetchPriority="high"/></div></section><section id="collection" className={styles.collection}><div className={styles.sectionTop}><h2>From Linet’s oven</h2><div className={styles.headingRule}/></div>{loading ? <Notice>Getting the oven ready…</Notice> : error ? <Notice error>{error}</Notice> : products.filter((product) => product.active).length ? <div className={styles.products}>{products.filter((product) => product.active).map((product) => <ProductCard key={product.id} product={product}/>)}</div> : <Notice>Our next batch is on its way. Please check back for available bakes.</Notice>}</section></>;
}
export default function Page() { return <Storefront><Home /></Storefront>; }
