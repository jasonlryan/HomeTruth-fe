import axios from 'axios';
import { isLocalDemoOrigin } from '../utils/localDemo';
import { setLocalInsurerSession } from '../utils/localInsurerSession';
import './api';
jest.mock('axios',()=>({create:jest.fn(()=>({interceptors:{request:{use:jest.fn()},response:{use:jest.fn()}}}))}));
jest.mock('../utils/localDemo',()=>({isLocalDemoOrigin:jest.fn()}));
const intercept=axios.create.mock.results[0].value.interceptors.request.use.mock.calls[0][0];
const [receive, fail] = axios.create.mock.results[0].value.interceptors.response.use.mock.calls[0];
const original={...process.env};
beforeEach(()=>{
 localStorage.clear(); isLocalDemoOrigin.mockReturnValue(true);
 Object.assign(process.env,{REACT_APP_LOCAL_INSURER_API:'true',REACT_APP_LOCAL_INSURER_PREVIEW:'true',REACT_APP_LOCAL_APPLIANCE_FLOW:'true'});
});
afterEach(()=>{process.env={...original};});
test('request interceptor attaches normal token to main but bearer only to bound insurer prefix',()=>{
 localStorage.setItem('token','main-token'); localStorage.setItem('user_email','maya.demo@example.invalid');
 expect(intercept({url:'/api/home-records',headers:{}})).toEqual({url:'/api/home-records',headers:{Authorization:'main-token'}});
 const user={id:77,email:'analyst.insurer.demo@example.invalid',role:'user'};
 localStorage.setItem('token','insurer-token');localStorage.setItem('userId','77');localStorage.setItem('user_email',user.email);
 setLocalInsurerSession('insurer-analyst','insurer-token',user);
 expect(intercept({url:'/api/partner-programmes',headers:{}})).toEqual({url:'/_local/insurer-api/api/partner-programmes',baseURL:'',headers:{Authorization:'Bearer insurer-token'}});
 expect(intercept({url:'/api/auth/login',headers:{}})).toEqual({url:'/api/auth/login',headers:{}});
});

test('rejects a prior account response after switching databases, including error responses',async()=>{
 localStorage.setItem('token','old-main-token'); localStorage.setItem('user_email','maya.demo@example.invalid');
 const config=intercept({url:'/api/home-records',headers:{}});
 localStorage.setItem('token','new-insurer-token');
 expect(()=>receive({config,data:{private:'old account'}})).toThrow(/account changed/);
 await expect(fail({config,response:{data:{private:'old account'}}})).rejects.toThrow(/account changed/);
});
