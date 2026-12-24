"""Protect the exact founder-approved V11 video and unchanged V10 poster integration."""
import hashlib
import re
import struct
import unittest
from html.parser import HTMLParser
from pathlib import Path
from build import build
import json

SITE = Path(__file__).resolve().parents[1]
VIDEO = 'assets/hero-v11.mp4'
POSTER = 'assets/hero-v10-poster.png'
VIDEO_SHA = '3880581d2ca76efe9d6360e2bed06199086f6edd5e94d364bbfb690d8c04fa0c'
POSTER_SHA = 'f32f6d04d13cce99d84cf24b12d84db3bfe3745aaebf0f2737ba6b0a8351dfd3'

class Elements(HTMLParser):
    def __init__(self, page):
        super().__init__()
        self.elements = []
        self.feed(page)
    def handle_starttag(self, tag, attrs):
        self.elements.append((tag, dict(attrs)))

class ApprovedHeroTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = (SITE/'index.html').read_text(encoding='utf-8')
        cls.elements = Elements(cls.html).elements

    def test_exact_approved_asset_hashes(self):
        for rel, digest in [(VIDEO, VIDEO_SHA), (POSTER, POSTER_SHA)]:
            with self.subTest(asset=rel):
                self.assertEqual(hashlib.sha256((SITE/rel).read_bytes()).hexdigest(), digest)
        data=(SITE/POSTER).read_bytes()
        self.assertEqual(data[:8], b'\x89PNG\r\n\x1a\n')
        self.assertEqual(struct.unpack('>II',data[16:24]),(1024,1462))

    def test_approved_v11_receipt_and_v10_evidence_preserved(self):
        receipt=json.loads((SITE.parent/'evidence/APPROVED-HERO-V11.json').read_text())
        self.assertEqual(receipt['asset_sha256'],VIDEO_SHA)
        self.assertEqual(receipt['poster_sha256'],POSTER_SHA)
        self.assertEqual(receipt['frames'],312)
        self.assertFalse(receipt['audio'])
        self.assertEqual(receipt['preimpact_floor_max_channel'],0)
        self.assertEqual(receipt['outside_permitted_masks_changed_pixels'],0)
        self.assertEqual(receipt['settled_pool_max_rgb_error'],0)
        prev=(SITE/'assets/hero-v10.mp4').read_bytes()
        self.assertEqual(hashlib.sha256(prev).hexdigest(),receipt['previous_asset_sha256'])

    def test_real_dom_controls_and_single_nonlooping_silent_video(self):
        videos=[a for tag,a in self.elements if tag=='video']
        self.assertEqual(len(videos),1)
        v=videos[0]
        self.assertEqual(v['data-src'],VIDEO)
        self.assertNotIn('src',v) # reduced/no-JS loads no motion file.
        self.assertNotIn('loop',v)
        self.assertNotIn('autoplay',v)
        self.assertIn('muted',v)
        self.assertIn('playsinline',v)
        self.assertEqual(v['preload'],'none')
        self.assertTrue(any(tag=='img' and a.get('src')==POSTER for tag,a in self.elements))
        self.assertTrue(any(tag=='button' and a.get('aria-controls')=='heroVideo' for tag,a in self.elements))
        anchors={a.get('href') for tag,a in self.elements if tag=='a'}
        actual_ids={a.get('id') for _,a in self.elements}
        for route in ('#top','#about','#artists','#book','#contact'):
            self.assertIn(route,anchors)
            self.assertIn(route[1:],actual_ids)

    def test_home_is_approved_hero_and_existing_sections_are_named_views(self):
        self.assertNotIn('Scroll to enter',self.html)
        self.assertIn('class="hero studio-view"',self.html)
        for marker in ('about-view','gallery-view','book-view','contact-view'):
            self.assertIn(marker,self.html)
        for old_id in ('top','about','experience','artists','baskets','book','visit','reviews','contact'):
            self.assertTrue(any(attrs.get('id')==old_id for _,attrs in self.elements),old_id)
            self.assertIn('#'+old_id,self.html)
        self.assertIn('body:not(:has(#about:target',self.html)
        self.assertIn('.studio-view{display:none}',self.html)
        self.assertIn('body:has(#artists:target,#baskets:target) .gallery-view',self.html)
        self.assertIn('body:has(#visit:target,#reviews:target,#contact:target',self.html)
        self.assertIn('<noscript><style>',self.html)
        self.assertIn("window.addEventListener?.('hashchange',routeChanged)",self.html)

    def test_smoke_color_controls_are_separate_from_original_media_and_navigation(self):
        for layer in ('smokeTintA','smokeTintB'):
            self.assertTrue(any(tag=='div' and a.get('id')==layer and a.get('aria-hidden')=='true' for tag,a in self.elements))
        for button in ('smokeColor','smokePause'):
            self.assertTrue(any(tag=='button' and a.get('id')==button and a.get('aria-controls')=='heroMedia' for tag,a in self.elements))
        self.assertIn('mix-blend-mode:color',self.html)
        self.assertNotIn('clip-path:polygon(',self.html)
        self.assertIn('radial-gradient(ellipse 17% 11% at 82% 28%',self.html)
        self.assertIn('transition:opacity 2400ms',self.html)
        self.assertIn('pointer-events:none',self.html)
        self.assertNotIn('hue-rotate(',self.html)
        self.assertIn("smokeArt.addEventListener('click'",self.html)
        self.assertIn("window.setInterval(()=>nextSmoke(),6000)",self.html)
        self.assertIn("phase!=='ended'||routeHref()!=='#top'",self.html)
        self.assertIn("smokeArt.classList.toggle('smoke-static',reduced.matches||smokePaused||phase==='paused')",self.html)
        self.assertIn('transition:none!important',self.html)

    def test_frameless_viewport_and_soft_edge_preserve_primary_art(self):
        self.assertIn('.hero{min-height:100svh;isolation:isolate;overflow:hidden;display:grid',self.html)
        self.assertIn('url("assets/hero-v10-poster.png") center 60% / cover',self.html)
        self.assertIn('filter:blur(72px) brightness(.24)',self.html)
        self.assertIn('aspect-ratio:1024/1462',self.html)
        self.assertIn('calc((100svh - 80px) * .7004104)',self.html)
        self.assertIn('background:transparent;border:0;outline:0;box-shadow:none',self.html)
        self.assertIn('mask-composite:intersect',self.html)
        self.assertIn('body:has(#about:target,#experience:target,#artists:target,#baskets:target,#book:target,#visit:target,#reviews:target,#contact:target,#contactInfo:target) .hero{display:none}',self.html)
        self.assertIn('black 4%,black 96%',self.html)
        self.assertIn('.hero-toolbar button{min-height:44px',self.html)
        self.assertIn('border:0;background:transparent;box-shadow:none',self.html)
        self.assertIn(':focus-visible{outline:2px solid var(--bone)',self.html)
        self.assertIn('#heroMotion,#smokePause{display:none!important}',self.html)
        self.assertNotIn('clip-path:polygon(',self.html)
        self.assertNotIn('hue-rotate(',self.html)

    def test_localized_welcome_glass_keeps_art_and_controls_unboxed(self):
        self.assertIn('.header::before{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;',self.html)
        self.assertIn('backdrop-filter:blur(9px) saturate(1.12)',self.html)
        self.assertIn('mask-image:linear-gradient(#000 45%,transparent 100%)',self.html)
        self.assertIn('.hero-toolbar::before{content:"";position:absolute;inset:-7px 0;z-index:-1;pointer-events:none;',self.html)
        self.assertIn('backdrop-filter:blur(8px) saturate(1.12)',self.html)
        self.assertIn('mask-image:radial-gradient(ellipse 67% 85% at 50% 100%',self.html)
        self.assertIn('.mobile-nav.open{background:rgba(12,9,12,.48);border:0;',self.html)
        self.assertIn('background:transparent;border:0;outline:0;box-shadow:none',self.html)

    def test_post_film_drift_uses_only_approved_smoke_texture(self):
        self.assertTrue(any(tag=='div' and a.get('class')=='smoke-drift' and a.get('aria-hidden')=='true' for tag,a in self.elements))
        self.assertIn('background:url("assets/hero-v10-poster.png") center / 100% 100%',self.html)
        self.assertIn('radial-gradient(ellipse 15% 13% at 84% 27%',self.html)
        self.assertIn('radial-gradient(ellipse 8% 15% at 97% 52%',self.html)
        self.assertIn("smokeArt.classList.toggle('smoke-flow',smokeSupported&&!reduced.matches&&phase==='ended'&&routeHref()==='#top')",self.html)
        self.assertIn('.smoke-static .smoke-drift::before{animation-play-state:paused}',self.html)
        self.assertIn('@media(prefers-reduced-motion:reduce){.hero-media .smoke-drift{display:none!important}}',self.html)
        self.assertIn("smokeArt.classList.remove('smoke-flow')",self.html)

    def test_reduced_motion_and_no_second_puddle_or_smoke_animation(self):
        self.assertIn('prefers-reduced-motion: reduce',self.html)
        self.assertIn("video.removeAttribute('src');video.load();",self.html)
        self.assertIn("video.addEventListener('ended'",self.html)
        self.assertIn('poster.hidden=false',self.html)
        self.assertIn('.hero-media video{z-index:1}',self.html)
        self.assertIn('.hero-media #heroPoster{z-index:2;pointer-events:none}',self.html)
        self.assertIn('requestVideoFrameCallback',self.html)
        self.assertIn('video.readyState<2',self.html)
        self.assertIn('object-fit:contain',self.html)
        self.assertNotIn('id="inkDrop"',self.html)
        self.assertNotIn('id="puddle"',self.html)
        self.assertNotIn("drop.addEventListener('animationiteration'",self.html)
        self.assertIn('content="noindex,nofollow"',self.html)
        self.assertNotIn('application/ld+json',self.html)
        studio=json.loads((SITE/'studio.json').read_text())
        self.assertFalse(studio['bookingUrl'])

    def test_generated_entrypoint_is_exact_template_build(self):
        studio=json.loads((SITE/'studio.json').read_text())
        self.assertEqual(self.html,build(studio,release=False))

if __name__=='__main__': unittest.main()
