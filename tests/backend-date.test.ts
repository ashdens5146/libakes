import {test} from 'node:test';
import assert from 'node:assert/strict';
import {displayDay} from '../components/admin/dates';
test('admin date labels preserve India date after UTC midnight boundary',()=>{
 assert.equal(displayDay('2026-12-01T20:00:00.000Z'),'2 Dec 2026');
 assert.equal(displayDay('2026-12-02'),'2 Dec 2026');
});
