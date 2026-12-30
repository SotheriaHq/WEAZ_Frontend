import { expect, test } from '@playwright/test';

const origin = 'http://127.0.0.1:4199';
const email = 'fixture-signin@example.test';

for (const theme of ['light', 'dark'] as const) {
  for (const width of [390, 1363]) {
    test(`Sign-in password is borderless with stable rounded geometry (${width}, ${theme === 'dark' ? 'embedded dark' : 'guest light'})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 936 });
      await page.addInitScript(() => {
        localStorage.setItem('aru.consent', JSON.stringify({ version: 1, decidedAt: new Date().toISOString(), analytics: false, thirdPartySignIn: false }));
      });
      const writes: string[] = [];
      const eligibility: unknown[] = [];
      await page.route('**/*', async route => {
        const req = route.request();
        const url = new URL(req.url()), path = url.pathname;
        if (url.origin === origin && ['GET','HEAD'].includes(req.method()) && ['document','script','stylesheet','font','image','media'].includes(req.resourceType())) return route.continue();
        const headers = { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': req.headers()['access-control-request-headers'] ?? 'authorization,content-type' };
        const ok = (data: unknown, status = 200) => route.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify({ statusCode: status, message: 'Fixture', data }) });
        if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
        if (req.method() === 'POST' && path.endsWith('/auth/login-options')) {
          eligibility.push(req.postDataJSON());
          return ok({ requestId: 'fixture-choice', methods: {password:true,google:false,passwordSetupAvailable:false}, message:'Continue with an available sign-in method.' });
        }
        if (req.method() === 'POST' && path.endsWith('/auth/refresh')) return ok({},401);
        if (!['GET','HEAD'].includes(req.method())) { writes.push(req.method() + ' ' + path); return route.abort(); }
        if (path.includes('/auth/') || path.endsWith('/users/me')) return ok({},401);
        return ok({});
      });
      // Signed-out ordinary Web is light by default; embedded WebView supports an explicit theme.
      await page.goto(theme === 'dark' ? '/login?surface=mobile-app&theme=dark' : '/login');
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      const submissions=await page.evaluateHandle(()=>{
        const trace={count:0};
        document.addEventListener('submit',()=>trace.count++,true);
        return trace;
      });
      const password = page.locator('#login-password');
      await expect(password).toHaveCount(0);
      await page.getByPlaceholder('name@example.com').fill(email);
      await page.getByRole('button', {name:'Continue',exact:true}).click();
      await page.getByRole('button', {name:'Use password',exact:true}).click();
      await expect(password).toBeVisible();
      await expect(password).toHaveValue('');
      const wrapper = password.locator('..');
      const geometry = () => password.evaluate(el => {
        const node = el as HTMLElement, css = getComputedStyle(el);
        return { width:node.offsetWidth,height:node.offsetHeight,radius:parseFloat(css.borderTopLeftRadius),borders:[css.borderTopWidth,css.borderRightWidth,css.borderBottomWidth,css.borderLeftWidth] };
      });
      // Capture only synthetic fixture geometry and matching style rules if the
      // expected border is still present; this is not a relaxation of the assertion.
      const diagnostic = await password.evaluate(el=>{
        const style = getComputedStyle(el);
        const known = ['border','border-width','border-top','border-top-width','border-style','border-color','border-top-color','border-top-style'];
        const matching:Array<{source:string;selector:string;declarations:string[]}>=[];
        const visit=(rules:CSSRuleList,source:string)=>{
          for(const rule of Array.from(rules)){
            if(rule instanceof CSSStyleRule){
              let matches=false;
              try{matches=el.matches(rule.selectorText);}catch{/* pseudo or unsupported selector */}
              if(matches){
                const declarations=known.flatMap(prop=>{const value=rule.style.getPropertyValue(prop);return value?[prop+':'+value+(rule.style.getPropertyPriority(prop)?' !important':'')]:[]});
                if(declarations.length)matching.push({source,selector:rule.selectorText,declarations});
              }
            }else if('cssRules' in rule){
              try{visit((rule as CSSGroupingRule).cssRules,source);}catch{/* inaccessible rule */}
            }
          }
        };
        for(const sheet of Array.from(document.styleSheets)){
          try{visit(sheet.cssRules,sheet.href?new URL(sheet.href).pathname:'inline');}catch{/* inaccessible external rules */}
        }
        return {id:el.id,className:el.className,ariaInvalid:el.getAttribute('aria-invalid'),border:style.borderTop,inline:(el as HTMLElement).style.borderWidth,matching};
      });
      if(diagnostic.border.startsWith('1px'))console.log('SYNTHETIC_PASSWORD_CASCADE '+JSON.stringify(diagnostic));
      const baseline = await geometry();
      expect(await submissions.jsonValue()).toEqual({count:0});
      expect(await password.getAttribute('aria-invalid')).toBeNull();
      await expect(page.locator('#login-password-error')).toHaveCount(0);
      expect(baseline.radius).toBeGreaterThanOrEqual(10);
      expect(baseline.borders).toEqual(['0px','0px','0px','0px']);
      await expect(wrapper).toHaveCSS('border-top-width','0px');
      await page.getByText('Password',{exact:true}).click();
      await expect(password).toBeFocused();
      await expect.poll(geometry).toEqual(baseline);
      // The shared focus movement remains visible, without a field border or highlight.
      await expect(password).toHaveCSS('box-shadow','none');
      await expect(password).toHaveCSS('scale','1.015');
      const reveal = page.getByRole('button',{name:'Show password',exact:true});
      await reveal.focus(); await page.keyboard.press('Enter');
      await expect(password).toHaveAttribute('type','text');
      await expect(page.getByRole('button',{name:'Hide password',exact:true})).toHaveAttribute('aria-pressed','true');
      await expect.poll(geometry).toEqual(baseline);
      await page.keyboard.press('Enter');
      await expect(password).toHaveAttribute('type','password');
      await expect(password).toHaveValue('');
      await expect.poll(geometry).toEqual(baseline);
      // Local blank-submit validation only; the request guard rejects every actual login.
      await page.getByRole('button',{name:'Sign In',exact:true}).click();
      await expect(password).toHaveAttribute('aria-invalid','true');
      expect(await submissions.jsonValue()).toEqual({count:1});
      await submissions.dispose();
      await expect(page.locator('#login-password-error')).toHaveText(/Password is required/);
      await expect(password).toHaveClass(/\berror\b/);
      await expect(password).toHaveCSS('border-top-width','1px');
      expect(eligibility).toHaveLength(1);
      expect(eligibility[0]).toMatchObject({email});
      expect(writes).toEqual([]);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
    });
  }
}
