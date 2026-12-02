import { body } from 'express-validator';

export const propertyValidator = [
  body('surveyNumber')
    .trim()
    .notEmpty()
    .withMessage('Survey number is required'),

  body('propertyType')
    .trim()
    .notEmpty()
    .withMessage('Property type is required'),

  body('area')
    .isFloat({ gt: 0 })
    .withMessage('Area must be a positive number'),

  body('areaUnit')
    .trim()
    .notEmpty()
    .withMessage('Area unit is required'),

  body('address')
    .trim()
    .notEmpty()
    .withMessage('Address is required'),

  body('district')
    .trim()
    .notEmpty()
    .withMessage('District is required'),

  body('state')
    .trim()
    .notEmpty()
    .withMessage('State is required'),

  // SRS §10.2: Latitude must be between -90 and +90
  body('latitude')
    .optional({ nullable: true })
    .isFloat({ min: -90, max: 90 })
    .withMessage('Latitude must be between -90 and 90'),

  // SRS §10.2: Longitude must be between -180 and +180
  body('longitude')
    .optional({ nullable: true })
    .isFloat({ min: -180, max: 180 })
    .withMessage('Longitude must be between -180 and 180'),
];
