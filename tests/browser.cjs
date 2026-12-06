const { chromium } = require('playwright');
(async () => {
    const { client } = await import('./harness.ts'), dispatch = client();
    const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--no-sandbox'] });
    try {
        const p = await b.newPage({ viewport: { width: 1440, height: 960 } });
        p.setDefaultTimeout(3500);
        const errors=[];p.on('pageerror', e => {errors.push(e.message);console.error(e)});
        p.on('console', e => { if (e.type() === 'error')
            console.log(e.text().slice(0, 200)); });
        await p.route('**/*', async (r) => {
            const q = r.request(), path = new URL(q.url()).pathname;
            if (path === '/api/events')
                return r.fulfill({ status: 204 });
            const res = await dispatch(path, q.postData() ?? undefined);
            if (res.status === 400)
                console.log(q.postData(), res.body);
            await r.fulfill({ status: res.status, body: res.body, contentType: res.headers['Content-Type'] });
        });
        await p.goto('http://127.0.0.1:4386/');
        await p.waitForTimeout(1900);
        console.log((await p.locator('body').innerText()).slice(-500));
        if (process.env.RELAY_SCREENSHOTS) await p.screenshot({ path: '../work/desktop.png' });
        await p.setViewportSize({ width: 390, height: 844 });
        await p.waitForTimeout(350);
        if (process.env.RELAY_SCREENSHOTS) await p.screenshot({ path: '../work/mobile.png' });
        await p.setViewportSize({ width: 1366, height: 768 });
        for (const link of await p.locator('.links button').all()) {
            await link.click();
            await p.waitForTimeout(50);
            console.log(await p.locator('h1').innerText(), await p.evaluate(() => document.documentElement.scrollWidth));
        }
        const assert = require('node:assert/strict');
        const nav = async (name) => p.locator('.links').getByText(name, { exact: true }).click();
        const press = async (name) => p.getByRole('button', { name, exact: true }).first().click();
        const fill = (key, value) => p.locator('[name="' + key + '"]').fill(value);
        await nav('Overview');
        const save = async (name) => { await press(name || 'Save'); await p.locator('.modal').waitFor({ state: 'hidden' }); };
        await p.locator('.legend button').last().click();
        assert.equal(await p.locator('.chart .graphLine').count(),1);
        await p.locator('.legend button').last().click();
        await p.keyboard.press('Control+k');
        await p.locator('.finder input').fill('Arjun Mehta');
        await p.keyboard.press('Enter');
        await p.locator('.profile .hero').waitFor();
        await p.waitForTimeout(300);if(process.env.RELAY_SCREENSHOTS)await p.screenshot({path:'../work/profile.png'});await press('Details');
        await press('Close');
        await nav('Customers');
        await p.locator('.sort').first().click();
        assert.equal(await p.locator('th').first().getAttribute('aria-sort'),'ascending');
        await press('New customer');
        await fill('display_name', 'Browser Example');
        await fill('phone_identifier', '+919899999991');
        await save();
        await p.locator('.tools input').first().fill('Browser Example');
        await p.locator('tbody tr').filter({ hasText: 'Browser Example' }).click();
        await p.locator('.profileActions').getByText('Consent',{exact:true}).click();
        await p.locator('[name=status]').selectOption('Opted in');
        await fill('evidence', 'checked');
        await fill('consent_source', 'Web');
        await save();
        await p.getByText('Opted in', { exact: true }).last().waitFor();
        await nav('Campaigns');
        await press('New campaign');
        await fill('campaign_name', 'QA Promotion');
        await press('Continue');
        await p.locator('[name=template_name]').selectOption('product_update');
        await fill('message', 'Hello');
        if(process.env.RELAY_SCREENSHOTS)await p.screenshot({path:'../work/studio.png'});
        await press('Continue');
        await save('Save draft');
        p.on('dialog', dialog => dialog.accept());
        for (const a of ['Approve audience', 'Launch dry run']) {
            await p.getByText('QA Promotion', { exact: true }).click();
            await save(a);
        }
        await nav('WhatsApp Inbox');
        await p.locator('.compose input').fill('Hello from automation');
        await p.locator('.compose .primary').click();
        await p.getByText(/DRY_RUN_NOT_SENT/).first().waitFor();
        await press('Simulate reply');
        await fill('message', 'STOP ALL');
        await save('Receive message');
        await p.locator('.sideinfo').getByText('Opted out').waitFor();
        await press('Escalate');
        await fill('issue', 'Customer asked for help');
        await save();
        await nav('Support Tickets');
        await p.getByText('Customer asked for help').waitFor();
        console.log('Browser CRUD, consent, approval + launch, dry run, opt-out and escalation passed');
        await p.setViewportSize({ width: 390, height: 844 });
        for (let i = 0; i < 18; i++) {
            await p.locator('header .icon').first().click();
            await p.locator('.links button').nth(i).click();
            const w = await p.evaluate(() => document.documentElement.scrollWidth);
            assert(w <= 390, 'Mobile overflow on page ' + i);
        }
        await p.locator('header .icon').first().click();
        await nav('Overview');
        await press('New campaign');
        await fill('campaign_name','Mobile review');
        for(let i=0;i<3;i++) {
            assert(await p.locator('.modal').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Mobile campaign dialog overflow '+i);
            if(i<2)await press('Continue');
        }
        await press('Close');
        await p.locator('.lower .list').first().click();
        await p.locator('.chathead button.icon').last().click();
        await p.locator('.profile').waitFor();
        assert(await p.locator('.modal').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Mobile profile overflow');
        await press('Close');
        assert.deepEqual(errors,[]);
        console.log('All 18 mobile pages and mobile campaign and profile dialogs passed');
    }
    finally {
        await b.close();
    }
})().catch(e => { console.error(e); process.exitCode = 1; });


