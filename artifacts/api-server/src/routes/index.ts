import { Router, type IRouter } from "express";
import modeditorRouter from "./modeditor";

const router: IRouter = Router();

router.use(modeditorRouter);

export default router;
