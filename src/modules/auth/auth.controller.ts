import { Request, Response } from "express";
import { sendSuccess } from "../../utils/apiResponse";
import * as authService from "./auth.service";
import { LoginInput, SignupInput } from "./auth.types";

export const signup = async (req: Request, res: Response): Promise<void> => {
  const user = await authService.signup(req.body as SignupInput);
  sendSuccess(res, 201, "User registered successfully", user);
};

export const login = async (req: Request, res: Response): Promise<void> => {
  const result = await authService.login(req.body as LoginInput);
  sendSuccess(res, 200, "Login successful", result);
};
