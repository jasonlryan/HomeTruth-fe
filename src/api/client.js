import axios from "axios";
import { routeLocalInsurerRequest } from "../utils/localInsurerSession";

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL;

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
});

const requestSessions = new WeakMap();

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("token");
    if (token && !["/api/auth/login", "/api/auth/register"].includes(config.url)) {
      config.headers["Authorization"] = token;
    }
    const routed = routeLocalInsurerRequest(config, token);
    requestSessions.set(routed, token);
    return routed;
  },
  (error) => Promise.reject(error)
);

const assertCurrentRequestSession = (config) => {
  if (config && requestSessions.has(config) &&
      requestSessions.get(config) !== localStorage.getItem("token")) {
    throw new Error("Your account changed while this request was in progress. Please retry.");
  }
};
api.interceptors.response.use(
  response => { assertCurrentRequestSession(response.config); return response; },
  error => {
    try { assertCurrentRequestSession(error.config); } catch (changed) { return Promise.reject(changed); }
    return Promise.reject(error);
  },
);

export default api;
