"""Explain a predicted rate as euro steps from a typical Tirana flat to this flat, adding up the parts of
step 1 and of the Tirana correction. All location inputs form one step. Also give the change in rate and
income for each amenity the flat lacks. These are differences between similar flats, not proof of cause.

Input: the fitted models and one flat.
Output: a base and steps that add up to the predicted rate, and the upgrades.
"""
