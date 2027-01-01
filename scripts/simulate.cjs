'use strict'
const {suite}=require('../native/simulation-check.cjs')
const hours=process.argv.slice(2).map(Number)
const results=(hours.length?hours:[0,8,24]).map(h=>suite(h))
console.log(JSON.stringify(results,null,2))
