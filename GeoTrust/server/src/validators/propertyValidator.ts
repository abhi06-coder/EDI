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

  // GIS Parcel Boundary Polygon: optional array of >= 3 [lat, lng] pairs
  body('boundary')
    .optional({ nullable: true })
    .custom((value) => {
      if (!Array.isArray(value)) {
        throw new Error('Boundary must be an array of [latitude, longitude] coordinates');
      }
      if (value.length > 0 && value.length < 3) {
        throw new Error('A parcel boundary polygon requires at least 3 corner coordinates');
      }
      for (const pt of value) {
        if (
          !Array.isArray(pt) ||
          pt.length !== 2 ||
          typeof pt[0] !== 'number' ||
          typeof pt[1] !== 'number' ||
          Number.isNaN(pt[0]) ||
          Number.isNaN(pt[1]) ||
          pt[0] < -90 ||
          pt[0] > 90 ||
          pt[1] < -180 ||
          pt[1] > 180
        ) {
          throw new Error('Each boundary point must be [lat (-90..90), lng (-180..180)]');
        }
      }
      return true;
    }),
];
